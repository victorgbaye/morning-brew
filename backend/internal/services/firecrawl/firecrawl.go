package firecrawl

import (
	"bytes"
	"encoding/json"
	"fmt"
	"net/http"
	"time"
)

const baseURL = "https://api.firecrawl.dev/v1"

type Client struct {
	apiKey     string
	httpClient *http.Client
}

func New(apiKey string) *Client {
	return &Client{
		apiKey:     apiKey,
		httpClient: &http.Client{Timeout: 30 * time.Second},
	}
}

// ScrapeResult holds parsed article content from Firecrawl.
type ScrapeResult struct {
	Markdown string        `json:"markdown"`
	Metadata ScrapeMetadata `json:"metadata"`
}

type ScrapeMetadata struct {
	Title       string `json:"title"`
	Description string `json:"description"`
	OgImage     string `json:"ogImage"`
	SourceURL   string `json:"sourceURL"`
}

type scrapeResponse struct {
	Success bool        `json:"success"`
	Data    ScrapeResult `json:"data"`
}

// Scrape fetches and parses the full content of a URL.
func (c *Client) Scrape(url string) (*ScrapeResult, error) {
	body, _ := json.Marshal(map[string]any{
		"url":             url,
		"formats":         []string{"markdown"},
		"onlyMainContent": true,
	})

	req, err := http.NewRequest(http.MethodPost, baseURL+"/scrape", bytes.NewReader(body))
	if err != nil {
		return nil, err
	}
	req.Header.Set("Authorization", "Bearer "+c.apiKey)
	req.Header.Set("Content-Type", "application/json")

	resp, err := c.httpClient.Do(req)
	if err != nil {
		return nil, fmt.Errorf("firecrawl scrape failed: %w", err)
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusOK {
		return nil, fmt.Errorf("firecrawl scrape returned %d", resp.StatusCode)
	}

	var result scrapeResponse
	if err := json.NewDecoder(resp.Body).Decode(&result); err != nil {
		return nil, fmt.Errorf("decode scrape response: %w", err)
	}
	return &result.Data, nil
}

type SearchResult struct {
	Title       string          `json:"title"`
	URL         string          `json:"url"`
	Description string          `json:"description"`
	PublishedAt *string         `json:"publishedAt,omitempty"`
	Source      string          `json:"source,omitempty"`
	Content     string          `json:"content,omitempty"`
	Metadata    *SearchMetadata `json:"metadata,omitempty"`
}

type SearchMetadata struct {
	OgImage string `json:"ogImage,omitempty"`
	Image   string `json:"image,omitempty"`
}

// GetImage returns the best available image URL from the search result.
func (r SearchResult) GetImage() string {
	if r.Metadata != nil {
		if r.Metadata.OgImage != "" {
			return r.Metadata.OgImage
		}
		if r.Metadata.Image != "" {
			return r.Metadata.Image
		}
	}
	return ""
}

type searchRequest struct {
	Query   string `json:"query"`
	Limit   int    `json:"limit"`
	Scrape  bool   `json:"scrapeOptions,omitempty"`
}

type searchResponse struct {
	Success bool           `json:"success"`
	Data    []SearchResult `json:"data"`
}

func (c *Client) Search(query string, limit int) ([]SearchResult, error) {
	body, _ := json.Marshal(searchRequest{Query: query, Limit: limit})

	req, err := http.NewRequest(http.MethodPost, baseURL+"/search", bytes.NewReader(body))
	if err != nil {
		return nil, err
	}
	req.Header.Set("Authorization", "Bearer "+c.apiKey)
	req.Header.Set("Content-Type", "application/json")

	resp, err := c.httpClient.Do(req)
	if err != nil {
		return nil, fmt.Errorf("firecrawl request failed: %w", err)
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusOK {
		return nil, fmt.Errorf("firecrawl returned status %d", resp.StatusCode)
	}

	var result searchResponse
	if err := json.NewDecoder(resp.Body).Decode(&result); err != nil {
		return nil, fmt.Errorf("failed to decode firecrawl response: %w", err)
	}

	return result.Data, nil
}

// InterestQuery carries enough info to build a category-aware search query.
type InterestQuery struct {
	Name string
	Type string
}

// buildQuery constructs a search query based on the interest type.
func buildQuery(iq InterestQuery) string {
	switch iq.Type {
	case "location":
		// Broad: top stories from AND about that region, not restricted to local outlets
		return fmt.Sprintf("top news stories from %s this week", iq.Name)
	case "technology", "business", "politics", "science", "sports",
		"entertainment", "health", "finance", "culture":
		return fmt.Sprintf("latest %s news today", iq.Name)
	default:
		return fmt.Sprintf("latest news about %s", iq.Name)
	}
}

// SearchMultiple runs searches for all interests in parallel and returns combined results.
func (c *Client) SearchMultiple(interests []InterestQuery, perInterest int) (map[string][]SearchResult, error) {
	type result struct {
		name  string
		items []SearchResult
	}

	ch := make(chan result, len(interests))
	for _, iq := range interests {
		go func(iq InterestQuery) {
			items, err := c.Search(buildQuery(iq), perInterest)
			if err != nil {
				ch <- result{name: iq.Name, items: nil}
				return
			}
			ch <- result{name: iq.Name, items: items}
		}(iq)
	}

	results := make(map[string][]SearchResult, len(interests))
	for range interests {
		r := <-ch
		if r.items != nil {
			results[r.name] = r.items
		}
	}
	return results, nil
}
