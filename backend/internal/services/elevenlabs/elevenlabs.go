package elevenlabs

import (
	"bytes"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"time"
)

const baseURL = "https://api.elevenlabs.io/v1"

// Default voice ID — Rachel (natural, warm tone good for news)
const defaultVoiceID = "21m00Tcm4TlvDq8ikWAM"

type Client struct {
	apiKey     string
	agentID    string
	httpClient *http.Client
}

func New(apiKey, agentID string) *Client {
	return &Client{
		apiKey:     apiKey,
		agentID:    agentID,
		httpClient: &http.Client{Timeout: 120 * time.Second},
	}
}

// TextToSpeech converts a script to audio and returns the MP3 bytes.
func (c *Client) TextToSpeech(script string) ([]byte, error) {
	body, _ := json.Marshal(map[string]any{
		"text":     script,
		"model_id": "eleven_turbo_v2_5",
		"voice_settings": map[string]any{
			"stability":        0.5,
			"similarity_boost": 0.75,
		},
	})

	req, err := http.NewRequest(http.MethodPost,
		fmt.Sprintf("%s/text-to-speech/%s", baseURL, defaultVoiceID),
		bytes.NewReader(body),
	)
	if err != nil {
		return nil, err
	}
	req.Header.Set("xi-api-key", c.apiKey)
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Accept", "audio/mpeg")

	resp, err := c.httpClient.Do(req)
	if err != nil {
		return nil, fmt.Errorf("elevenlabs tts request failed: %w", err)
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusOK {
		body, _ := io.ReadAll(resp.Body)
		return nil, fmt.Errorf("elevenlabs returned %d: %s", resp.StatusCode, string(body))
	}

	return io.ReadAll(resp.Body)
}

// AgentID returns the configured agent ID.
func (c *Client) AgentID() string {
	return c.agentID
}
