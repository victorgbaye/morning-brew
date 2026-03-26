package claude

import (
	"context"
	"fmt"
	"strings"

	anthropic "github.com/anthropics/anthropic-sdk-go"
	"github.com/anthropics/anthropic-sdk-go/option"

	"github.com/victorgbaye/morning-brief/internal/services/firecrawl"
)

type Client struct {
	client anthropic.Client
}

func New(apiKey string) *Client {
	return &Client{client: anthropic.NewClient(option.WithAPIKey(apiKey))}
}

type PodcastScript struct {
	Title  string
	Script string
}

// ScriptSection represents a named chapter with its fractional position in the script (0.0–1.0).
type ScriptSection struct {
	Name     string  `json:"name"`
	Fraction float64 `json:"fraction"`
}

// ParseSections extracts [SECTION: Name] markers and returns their fractional positions.
func ParseSections(script string) []ScriptSection {
	total := len(script)
	if total == 0 {
		return nil
	}
	var sections []ScriptSection
	charPos := 0
	for _, line := range strings.Split(script, "\n") {
		trimmed := strings.TrimSpace(line)
		if strings.HasPrefix(trimmed, "[SECTION:") && strings.HasSuffix(trimmed, "]") {
			name := strings.TrimSpace(strings.TrimSuffix(strings.TrimPrefix(trimmed, "[SECTION:"), "]"))
			if name != "" {
				sections = append(sections, ScriptSection{
					Name:     name,
					Fraction: float64(charPos) / float64(total),
				})
			}
		}
		charPos += len(line) + 1
	}
	return sections
}

// StripSectionMarkers removes [SECTION: ...] lines so they are not read aloud by TTS.
func StripSectionMarkers(script string) string {
	lines := strings.Split(script, "\n")
	out := make([]string, 0, len(lines))
	for _, line := range lines {
		if !strings.HasPrefix(strings.TrimSpace(line), "[SECTION:") {
			out = append(out, line)
		}
	}
	return strings.TrimSpace(strings.Join(out, "\n"))
}

// introStyles are varied opening lines for episode scripts. One is chosen at random by Claude.
const episodeIntroStyles = `Pick ONE of these intro styles (vary it — don't always use the first):
1. "On the news today in [topic]..."
2. "Breaking from the world of [topic]..."
3. "In [topic] news today..."
4. "Here's what's happening in [topic]..."
5. "Catching you up on [topic]..."`

// GenerateEpisodeScript creates a short ~90-second focused script for a single interest.
func (c *Client) GenerateEpisodeScript(ctx context.Context, userName, interestName string, articles []firecrawl.SearchResult) (*PodcastScript, error) {
	var sb strings.Builder
	for i, a := range articles {
		if i >= 4 {
			break
		}
		sb.WriteString(fmt.Sprintf("- **%s** (%s): %s\n\n", a.Title, a.Source, a.Description))
	}

	prompt := fmt.Sprintf(`You are a concise podcast host. Write a 60-90 second news update (~150-180 words) focused entirely on "%s".

Guidelines:
- %s
- Do NOT mention the listener's name
- Cover 2-3 key stories naturally and conversationally
- No formal anchor style — warm and direct
- Close with a brief line like "That's the latest on [topic]." or "Stay tuned for more."
- No stage directions, pure spoken text only
- First line must be "TITLE: <short punchy title>", then a blank line, then the script

Latest stories about %s:
%s`, interestName, episodeIntroStyles, interestName, sb.String())

	msg, err := c.client.Messages.New(ctx, anthropic.MessageNewParams{
		Model:     "claude-haiku-4-5-20251001",
		MaxTokens: 450,
		Messages: []anthropic.MessageParam{
			anthropic.NewUserMessage(anthropic.NewTextBlock(prompt)),
		},
	})
	if err != nil {
		return nil, fmt.Errorf("claude api error: %w", err)
	}
	if len(msg.Content) == 0 {
		return nil, fmt.Errorf("empty response from claude")
	}
	return parseScript(msg.Content[0].Text, interestName+" Update"), nil
}

func parseScript(raw, defaultTitle string) *PodcastScript {
	title := defaultTitle
	script := raw
	if strings.HasPrefix(raw, "TITLE:") {
		lines := strings.SplitN(raw, "\n", 3)
		title = strings.TrimSpace(strings.TrimPrefix(lines[0], "TITLE:"))
		if len(lines) >= 3 {
			script = strings.TrimSpace(lines[2])
		}
	}
	return &PodcastScript{Title: title, Script: script}
}

// boilerplatePatterns are line-level signals of non-article content to strip before sending to Claude.
var boilerplatePatterns = []string{
	"cookie", "Cookie", "GDPR", "gdpr", "privacy policy", "Privacy Policy",
	"Accept All", "Decline All", "Manage Preferences", "newsletter", "Newsletter",
	"Subscribe now", "subscribe now", "Sign up for", "sign up for",
	"For Subscribers", "subscriber only", "Create an account",
	"Follow us on", "Share this", "Related Articles", "Related Stories",
	"![", "\\\\", "· \\", "](https://", // image tags and escaped chars that are pure noise
}

// prefilterMarkdown removes obvious boilerplate lines before sending to Claude.
func prefilterMarkdown(md string) string {
	lines := strings.Split(md, "\n")
	out := make([]string, 0, len(lines))
	for _, line := range lines {
		skip := false
		for _, pat := range boilerplatePatterns {
			if strings.Contains(line, pat) {
				skip = true
				break
			}
		}
		if !skip {
			out = append(out, line)
		}
	}
	return strings.TrimSpace(strings.Join(out, "\n"))
}

// CategoryTitle returns a friendly display title for a category key.
func CategoryTitle(category string) string {
	titles := map[string]string{
		"technology": "Tech Briefing", "business": "Business Update",
		"politics": "Politics & Policy", "science": "Science & Discovery",
		"sports": "Sports Roundup", "entertainment": "Entertainment Buzz",
		"health": "Health & Wellness", "finance": "Finance & Markets",
		"culture": "Culture & Trends", "topic": "World News",
	}
	if t, ok := titles[category]; ok {
		return t
	}
	// Location or custom — capitalise each word
	words := strings.Fields(category)
	for i, w := range words {
		if len(w) > 0 {
			words[i] = strings.ToUpper(w[:1]) + w[1:]
		}
	}
	return strings.Join(words, " ") + " News"
}

// GenerateCategoryScript creates a focused ~2-3 minute episode for a single category.
func (c *Client) GenerateCategoryScript(ctx context.Context, userName, categoryName string, results map[string][]firecrawl.SearchResult) (*PodcastScript, error) {
	var sb strings.Builder
	for topic, articles := range results {
		sb.WriteString(fmt.Sprintf("\n## %s\n", topic))
		for i, a := range articles {
			if i >= 3 {
				break
			}
			sb.WriteString(fmt.Sprintf("- **%s** (%s)\n  %s\n\n", a.Title, a.Source, a.Description))
		}
	}

	prompt := fmt.Sprintf(`You are a podcast host. Write a focused 2-3 minute news episode (~300-400 words) for the "%s" category.

Guidelines:
- Pick ONE of these intro styles (vary it):
  1. "On the news today in %s..."
  2. "Here's what's happening in %s right now..."
  3. "In %s news today..."
  4. "Catching you up on %s..."
  5. "Breaking from the world of %s..."
- Do NOT mention the listener's name
- Cover 3-5 key stories naturally and conversationally
- Be specific: what happened, why it matters
- End with a brief sign-off like "That's your %s briefing." or "More as it develops."
- No stage directions — pure spoken text only
- IMPORTANT: Insert [SECTION: TopicName] on its own line at the start of each sub-topic (the first one must be the very first line after TITLE)
- Format: first line "TITLE: <short title>", blank line, [SECTION: %s], then script

Stories:
%s`, categoryName, categoryName, categoryName, categoryName, categoryName, categoryName, categoryName, categoryName, sb.String())

	msg, err := c.client.Messages.New(ctx, anthropic.MessageNewParams{
		Model:     "claude-haiku-4-5-20251001",
		MaxTokens: 900,
		Messages: []anthropic.MessageParam{
			anthropic.NewUserMessage(anthropic.NewTextBlock(prompt)),
		},
	})
	if err != nil {
		return nil, fmt.Errorf("claude api error: %w", err)
	}
	if len(msg.Content) == 0 {
		return nil, fmt.Errorf("empty response from claude")
	}
	return parseScript(msg.Content[0].Text, categoryName+" Update"), nil
}

// CategorizeInterest determines the best category for a user-typed interest.
func (c *Client) CategorizeInterest(ctx context.Context, text string) (string, error) {
	prompt := fmt.Sprintf(`Categorize this interest into exactly one of these categories:
technology, business, politics, science, sports, entertainment, health, finance, culture, location

Interest: "%s"

Rules:
- "location" is ONLY for geographic places (countries, cities, regions like "Nigeria", "London", "Southeast Asia")
- Choose the single best matching category
- Respond with ONLY the lowercase category name, nothing else`, text)

	msg, err := c.client.Messages.New(ctx, anthropic.MessageNewParams{
		Model:     "claude-haiku-4-5-20251001",
		MaxTokens: 10,
		Messages: []anthropic.MessageParam{
			anthropic.NewUserMessage(anthropic.NewTextBlock(prompt)),
		},
	})
	if err != nil {
		return "topic", nil // graceful fallback
	}
	if len(msg.Content) == 0 {
		return "topic", nil
	}
	cat := strings.TrimSpace(strings.ToLower(msg.Content[0].Text))
	valid := map[string]bool{
		"technology": true, "business": true, "politics": true, "science": true,
		"sports": true, "entertainment": true, "health": true, "finance": true,
		"culture": true, "location": true,
	}
	if !valid[cat] {
		return "topic", nil
	}
	return cat, nil
}

// GenerateArticleBrief writes a 60-word spoken radio-style brief for a single news story.
func (c *Client) GenerateArticleBrief(ctx context.Context, title, snippet string) (string, error) {
	prompt := fmt.Sprintf(`Write a 50-70 word spoken news brief for a news radio app about this story. Be direct, engaging, and conversational — like a radio anchor reading a headline. No "I", no "Here is", no markdown. End with one sentence on why it matters.

Story: %s
Details: %s

Brief:`, title, snippet)

	msg, err := c.client.Messages.New(ctx, anthropic.MessageNewParams{
		Model:     "claude-haiku-4-5-20251001",
		MaxTokens: 150,
		Messages: []anthropic.MessageParam{
			anthropic.NewUserMessage(anthropic.NewTextBlock(prompt)),
		},
	})
	if err != nil {
		return "", fmt.Errorf("claude api error: %w", err)
	}
	if len(msg.Content) == 0 {
		return "", fmt.Errorf("empty response")
	}
	return strings.TrimSpace(msg.Content[0].Text), nil
}

// CleanArticle takes raw scraped markdown and returns a clean summary and body.
func (c *Client) CleanArticle(ctx context.Context, title, rawMarkdown string) (summary, body string, err error) {
	// Pre-filter obvious noise before sending to Claude
	filtered := prefilterMarkdown(rawMarkdown)

	// Truncate to keep token cost low
	if len(filtered) > 5000 {
		filtered = filtered[:5000]
	}

	// If almost nothing is left after filtering, work from the original
	if len(filtered) < 200 && len(rawMarkdown) > 200 {
		filtered = rawMarkdown
		if len(filtered) > 5000 {
			filtered = filtered[:5000]
		}
	}

	prompt := fmt.Sprintf(`You are a news editor. Given the scraped content of a web article, write a clean version for a reader app.

Article title: %s

Scraped content:
%s

Instructions:
- Write a SUMMARY: one or two sentences capturing the key point of the article.
- Write a BODY: 3-5 paragraphs retelling the article's main content in clear, readable prose.
- Always produce useful output based on whatever content is available — even if partial.
- Do not mention cookies, newsletters, subscriptions, navigation, or paywalls.
- Plain prose only — no markdown, no bullet points, no links, no image references.

Format your response exactly as:
SUMMARY: <sentences>
BODY:
<paragraphs separated by blank lines>`, title, filtered)

	msg, err := c.client.Messages.New(ctx, anthropic.MessageNewParams{
		Model:     "claude-haiku-4-5-20251001",
		MaxTokens: 900,
		Messages: []anthropic.MessageParam{
			anthropic.NewUserMessage(anthropic.NewTextBlock(prompt)),
		},
	})
	if err != nil {
		return "", "", fmt.Errorf("claude api error: %w", err)
	}
	if len(msg.Content) == 0 {
		return "", "", fmt.Errorf("empty response from claude")
	}

	raw := msg.Content[0].Text
	summaryLine := ""
	bodyText := ""
	if idx := strings.Index(raw, "SUMMARY:"); idx >= 0 {
		rest := raw[idx+len("SUMMARY:"):]
		if bodyIdx := strings.Index(rest, "BODY:"); bodyIdx >= 0 {
			summaryLine = strings.TrimSpace(rest[:bodyIdx])
			bodyText = strings.TrimSpace(rest[bodyIdx+len("BODY:"):])
		} else {
			summaryLine = strings.TrimSpace(rest)
		}
	} else {
		bodyText = strings.TrimSpace(raw)
	}

	return summaryLine, bodyText, nil
}

func (c *Client) GeneratePodcastScript(ctx context.Context, userName string, results map[string][]firecrawl.SearchResult) (*PodcastScript, error) {
	// Build context from search results
	var sb strings.Builder
	for interest, articles := range results {
		sb.WriteString(fmt.Sprintf("\n## %s\n", interest))
		for i, a := range articles {
			if i >= 3 {
				break
			}
			sb.WriteString(fmt.Sprintf("- **%s** (%s)\n  %s\n  URL: %s\n\n", a.Title, a.Source, a.Description, a.URL))
		}
	}

	// Build ordered interest list for consistent section ordering
	var interestOrder []string
	seen := map[string]bool{}
	for interest := range results {
		if !seen[interest] {
			seen[interest] = true
			interestOrder = append(interestOrder, interest)
		}
	}

	prompt := fmt.Sprintf(`You are a professional podcast host creating a morning news briefing.

Write a warm, engaging, conversational script summarizing the latest news across these interests.

Guidelines:
- Pick ONE of these opening styles (vary it — don't repeat the same one):
  1. "On the news today..."
  2. "Here's what's making headlines this morning..."
  3. "Good morning — let's get into today's stories..."
  4. "Here's your morning briefing..."
  5. "This morning in the news..."
- Do NOT mention the listener's name at any point
- Cover each interest area naturally, transitioning smoothly between topics
- Keep the total script to about 4-5 minutes of speaking time (~600-750 words)
- Use conversational language, not formal news anchor style
- Mention specific stories and why they matter
- End with a sign-off like "That's your morning brief — have a great day." (no name)
- Do NOT include stage directions or [PAUSE] markers — pure spoken text only
- IMPORTANT: At the very start of each interest topic section (before any content for that topic), insert a marker on its own line in this exact format: [SECTION: TopicName] where TopicName is the interest name. The first section marker must be the very first line of the script body (after the TITLE line and blank line).
- Format: first line "TITLE: <title>", then a blank line, then [SECTION: FirstTopic] immediately, then the script

Here are the latest stories:
%s`, sb.String())

	msg, err := c.client.Messages.New(ctx, anthropic.MessageNewParams{
		Model:     "claude-haiku-4-5-20251001",
		MaxTokens: 1500,
		Messages: []anthropic.MessageParam{
			anthropic.NewUserMessage(anthropic.NewTextBlock(prompt)),
		},
	})
	if err != nil {
		return nil, fmt.Errorf("claude api error: %w", err)
	}

	if len(msg.Content) == 0 {
		return nil, fmt.Errorf("empty response from claude")
	}

	if len(msg.Content) == 0 {
		return nil, fmt.Errorf("empty response from claude")
	}
	return parseScript(msg.Content[0].Text, "Your Morning Brief"), nil
}
