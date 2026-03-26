package scheduler

import (
	"context"
	"encoding/json"
	"fmt"
	"log"
	"strings"
	"sync"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/robfig/cron/v3"

	"github.com/victorgbaye/morning-brief/internal/models"
	"github.com/victorgbaye/morning-brief/internal/services/claude"
	"github.com/victorgbaye/morning-brief/internal/services/elevenlabs"
	"github.com/victorgbaye/morning-brief/internal/services/firecrawl"
	s3svc "github.com/victorgbaye/morning-brief/internal/services/s3"
)

type Scheduler struct {
	cron      *cron.Cron
	db        *pgxpool.Pool
	firecrawl *firecrawl.Client
	claude    *claude.Client
	eleven    *elevenlabs.Client
	s3        *s3svc.Client
}

func New(db *pgxpool.Pool, fc *firecrawl.Client, cl *claude.Client, el *elevenlabs.Client, s3 *s3svc.Client) *Scheduler {
	return &Scheduler{
		cron:      cron.New(cron.WithLocation(time.UTC)),
		db:        db,
		firecrawl: fc,
		claude:    cl,
		eleven:    el,
		s3:        s3,
	}
}

func (s *Scheduler) Start() {
	s.cron.AddFunc("* * * * *", func() { s.dispatchDueUsers() })
	s.cron.Start()
	log.Println("scheduler started")
}

func (s *Scheduler) Stop() { s.cron.Stop() }

func (s *Scheduler) dispatchDueUsers() {
	rows, err := s.db.Query(context.Background(), `
		SELECT id, name, email, delivery_time, timezone
		FROM users
		WHERE to_char(NOW() AT TIME ZONE timezone, 'HH24:MI') = delivery_time::text
	`)
	if err != nil {
		log.Printf("scheduler: failed to query users: %v", err)
		return
	}
	defer rows.Close()

	for rows.Next() {
		var u models.User
		var deliveryTime string
		if err := rows.Scan(&u.ID, &u.Name, &u.Email, &deliveryTime, &u.Timezone); err != nil {
			continue
		}
		go func(user models.User) {
			if err := s.GeneratePodcast(context.Background(), user.ID.String()); err != nil {
				log.Printf("scheduler: failed for %s: %v", user.Email, err)
			}
		}(u)
	}
}

// GeneratePodcast groups interests by category and generates one podcast per category in parallel.
func (s *Scheduler) GeneratePodcast(ctx context.Context, userID string) error {
	var user models.User
	err := s.db.QueryRow(ctx, `SELECT id, name FROM users WHERE id = $1`, userID).Scan(&user.ID, &user.Name)
	if err != nil {
		return fmt.Errorf("user not found: %w", err)
	}

	rows, err := s.db.Query(ctx, `SELECT id, name, type FROM interests WHERE user_id = $1`, userID)
	if err != nil {
		return fmt.Errorf("fetch interests: %w", err)
	}
	var interests []models.Interest
	for rows.Next() {
		var i models.Interest
		rows.Scan(&i.ID, &i.Name, &i.Type)
		interests = append(interests, i)
	}
	rows.Close()

	if len(interests) == 0 {
		return fmt.Errorf("user %s has no interests", userID)
	}

	// Generate one podcast per individual interest in parallel
	var wg sync.WaitGroup
	for _, interest := range interests {
		wg.Add(1)
		go func(i models.Interest) {
			defer wg.Done()
			catKey := string(i.Type)
			if catKey == "location" {
				catKey = strings.ToLower(i.Name)
			}
			s.generateCategory(ctx, user, catKey, i.Name, []models.Interest{i})
		}(interest)
	}
	wg.Wait()

	log.Printf("all category podcasts generated for user %s", userID)
	return nil
}

// defaultCategoryQueries provides fallback search queries when a user has no interests in a category.
var defaultCategoryQueries = map[string][]firecrawl.InterestQuery{
	"technology":    {{Name: "latest technology and AI news today", Type: "technology"}, {Name: "tech industry updates", Type: "technology"}},
	"business":      {{Name: "business and economy news today", Type: "business"}, {Name: "markets and corporate news", Type: "business"}},
	"politics":      {{Name: "political news today", Type: "politics"}, {Name: "world politics and government news", Type: "politics"}},
	"science":       {{Name: "science discoveries and research today", Type: "science"}, {Name: "space and nature news", Type: "science"}},
	"sports":        {{Name: "sports news and results today", Type: "sports"}, {Name: "football basketball tennis news", Type: "sports"}},
	"entertainment": {{Name: "entertainment news today", Type: "entertainment"}, {Name: "movies TV music celebrity news", Type: "entertainment"}},
	"health":        {{Name: "health and wellness news today", Type: "health"}, {Name: "medical research and fitness news", Type: "health"}},
	"finance":       {{Name: "financial markets and investing news today", Type: "finance"}, {Name: "stocks cryptocurrency economy", Type: "finance"}},
	"culture":       {{Name: "culture arts and society news today", Type: "culture"}, {Name: "social trends and lifestyle", Type: "culture"}},
	"topic":         {{Name: "world news headlines today", Type: "topic"}, {Name: "global breaking news", Type: "topic"}},
}

// GenerateSingleCategory generates a podcast for one specific category for the user.
// If the user already has a podcast for this category today, it's a no-op.
// Uses the user's own interests for this category if any, otherwise uses default queries.
func (s *Scheduler) GenerateSingleCategory(ctx context.Context, userID, category string) error {
	var user models.User
	err := s.db.QueryRow(ctx, `SELECT id, name FROM users WHERE id = $1`, userID).Scan(&user.ID, &user.Name)
	if err != nil {
		return fmt.Errorf("user not found: %w", err)
	}

	// Check if today's podcast for this category already exists
	var count int
	s.db.QueryRow(ctx, `SELECT COUNT(*) FROM podcasts WHERE user_id = $1 AND category = $2 AND created_at >= NOW() - INTERVAL '24 hours'`, user.ID, category).Scan(&count)
	if count > 0 {
		return nil
	}

	// Use user's own interests for this category if available
	rows, _ := s.db.Query(ctx, `SELECT id, name, type FROM interests WHERE user_id = $1 AND type = $2`, userID, category)
	var interests []models.Interest
	if rows != nil {
		defer rows.Close()
		for rows.Next() {
			var i models.Interest
			rows.Scan(&i.ID, &i.Name, &i.Type)
			interests = append(interests, i)
		}
	}

	displayName := claude.CategoryTitle(category)

	if len(interests) > 0 {
		go s.generateCategory(ctx, user, category, displayName, interests)
	} else {
		go s.generateCategoryDefault(ctx, user, category, displayName)
	}
	return nil
}

// generateCategoryDefault runs the pipeline for a category using default queries (no user interests).
func (s *Scheduler) generateCategoryDefault(ctx context.Context, user models.User, catKey, displayName string) {
	queries := defaultCategoryQueries[catKey]
	if len(queries) == 0 {
		queries = []firecrawl.InterestQuery{{Name: "latest " + catKey + " news today", Type: catKey}}
	}

	var podcastID string
	err := s.db.QueryRow(ctx,
		`INSERT INTO podcasts (user_id, title, script, category, interest_name, status) VALUES ($1, $2, '', $3, $4, 'generating') RETURNING id`,
		user.ID, "Generating "+displayName+"…", catKey, displayName,
	).Scan(&podcastID)
	if err != nil {
		log.Printf("generateCategoryDefault %s: create record: %v", catKey, err)
		return
	}

	fail := func(msg string, e error) {
		log.Printf("generateCategoryDefault %s [%s]: %s: %v", catKey, podcastID, msg, e)
		s.db.Exec(ctx, `UPDATE podcasts SET status='failed' WHERE id=$1`, podcastID)
	}

	searchResults, err := s.firecrawl.SearchMultiple(queries, 5)
	if err != nil {
		fail("firecrawl", err)
		return
	}

	script, err := s.claude.GenerateCategoryScript(ctx, user.Name, displayName, searchResults)
	if err != nil {
		fail("claude", err)
		return
	}

	sections := claude.ParseSections(script.Script)
	sectionsJSON, _ := json.Marshal(sections)
	cleanScript := claude.StripSectionMarkers(script.Script)

	audioData, err := s.eleven.TextToSpeech(cleanScript)
	if err != nil {
		fail("tts", err)
		return
	}

	audioURL, err := s.s3.UploadAudio(ctx, audioData)
	if err != nil {
		fail("s3", err)
		return
	}

	now := time.Now()
	_, err = s.db.Exec(ctx,
		`UPDATE podcasts SET title=$1, script=$2, audio_url=$3, sections=$4, status='ready', generated_at=$5 WHERE id=$6`,
		script.Title, cleanScript, audioURL, string(sectionsJSON), now, podcastID,
	)
	if err != nil {
		fail("update", err)
		return
	}

	for _, articles := range searchResults {
		for _, a := range articles {
			s.db.Exec(ctx,
				`INSERT INTO articles (podcast_id, interest_id, title, url, source, snippet, published_at) VALUES ($1,$2,$3,$4,$5,$6,$7)`,
				podcastID, nil, a.Title, a.URL, a.Source, a.Description, a.PublishedAt,
			)
		}
	}

	log.Printf("category podcast ready (default): %s (%s) for user %s", displayName, podcastID, user.ID)
}

// generateCategory runs the full pipeline for one category and saves the podcast record.
func (s *Scheduler) generateCategory(ctx context.Context, user models.User, catKey, displayName string, interests []models.Interest) {
	// Create generating placeholder
	var podcastID string
	err := s.db.QueryRow(ctx,
		`INSERT INTO podcasts (user_id, title, script, category, interest_name, status) VALUES ($1, $2, '', $3, $4, 'generating') RETURNING id`,
		user.ID, "Generating "+displayName+"…", catKey, displayName,
	).Scan(&podcastID)
	if err != nil {
		log.Printf("generateCategory %s: create record: %v", catKey, err)
		return
	}

	fail := func(msg string, e error) {
		log.Printf("generateCategory %s [%s]: %s: %v", catKey, podcastID, msg, e)
		s.db.Exec(ctx, `UPDATE podcasts SET status='failed' WHERE id=$1`, podcastID)
	}

	// Build search queries
	queries := make([]firecrawl.InterestQuery, len(interests))
	for i, interest := range interests {
		queries[i] = firecrawl.InterestQuery{Name: interest.Name, Type: string(interest.Type)}
	}

	searchResults, err := s.firecrawl.SearchMultiple(queries, 5)
	if err != nil {
		fail("firecrawl", err)
		return
	}

	// Generate category-focused script
	script, err := s.claude.GenerateCategoryScript(ctx, user.Name, displayName, searchResults)
	if err != nil {
		fail("claude", err)
		return
	}

	// Parse section markers, strip for TTS
	sections := claude.ParseSections(script.Script)
	sectionsJSON, _ := json.Marshal(sections)
	cleanScript := claude.StripSectionMarkers(script.Script)

	// TTS
	audioData, err := s.eleven.TextToSpeech(cleanScript)
	if err != nil {
		fail("tts", err)
		return
	}

	// Upload to S3
	audioURL, err := s.s3.UploadAudio(ctx, audioData)
	if err != nil {
		fail("s3", err)
		return
	}

	// Mark ready
	now := time.Now()
	_, err = s.db.Exec(ctx,
		`UPDATE podcasts SET title=$1, script=$2, audio_url=$3, sections=$4, status='ready', generated_at=$5 WHERE id=$6`,
		script.Title, cleanScript, audioURL, string(sectionsJSON), now, podcastID,
	)
	if err != nil {
		fail("update", err)
		return
	}

	// Save articles and collect IDs + snippets for per-article audio generation
	type savedArticle struct {
		id      string
		title   string
		snippet string
	}
	var saved []savedArticle

	for interestName, articles := range searchResults {
		var interestID *string
		for _, i := range interests {
			if strings.EqualFold(i.Name, interestName) {
				id := i.ID.String()
				interestID = &id
				break
			}
		}
		for _, a := range articles {
			imageURL := a.GetImage()
			var imgArg interface{}
			if imageURL != "" {
				imgArg = imageURL
			}
			var articleID string
			err := s.db.QueryRow(ctx,
				`INSERT INTO articles (podcast_id, interest_id, title, url, source, snippet, image_url, published_at)
				 VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id`,
				podcastID, interestID, a.Title, a.URL, a.Source, a.Description,
				imgArg, a.PublishedAt,
			).Scan(&articleID)
			if err != nil {
				continue
			}
			if a.Description != "" {
				saved = append(saved, savedArticle{id: articleID, title: a.Title, snippet: a.Description})
			}
		}
	}

	// Generate per-article audio using Claude to write a proper spoken brief (sequential to avoid rate limits)
	for _, sa := range saved {
		brief, err := s.claude.GenerateArticleBrief(ctx, sa.title, sa.snippet)
		if err != nil {
			// Fallback to raw snippet capped at 300 chars
			brief = sa.snippet
			if len(brief) > 300 {
				brief = brief[:300]
			}
		}
		audioData, err := s.eleven.TextToSpeech(brief)
		if err != nil {
			log.Printf("generateCategory %s: article tts: %v", catKey, err)
			continue
		}
		articleAudioURL, err := s.s3.UploadAudio(ctx, audioData)
		if err != nil {
			log.Printf("generateCategory %s: article s3: %v", catKey, err)
			continue
		}
		s.db.Exec(ctx, `UPDATE articles SET audio_url = $1 WHERE id = $2`, articleAudioURL, sa.id)
	}

	log.Printf("category podcast ready: %s (%s) for user %s", displayName, podcastID, user.ID)
}
