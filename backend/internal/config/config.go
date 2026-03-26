package config

import (
	"log"
	"os"

	"github.com/joho/godotenv"
)

type Config struct {
	Port string

	DatabaseURL string

	JWTSecret        string
	GoogleClientID   string
	GoogleClientSecret string
	GoogleRedirectURL  string

	FirecrawlAPIKey string

	AnthropicAPIKey string

	ElevenLabsAPIKey  string
	ElevenLabsAgentID string

	AWSS3Bucket    string
	AWSRegion      string
	AWSAccessKeyID string
	AWSSecretKey   string

	FrontendURL string
}

func Load() *Config {
	if err := godotenv.Load(); err != nil {
		log.Println("no .env file found, reading from environment")
	}

	return &Config{
		Port:        getEnv("PORT", "8080"),
		DatabaseURL: mustGetEnv("DATABASE_URL"),

		JWTSecret:          mustGetEnv("JWT_SECRET"),
		GoogleClientID:     mustGetEnv("GOOGLE_CLIENT_ID"),
		GoogleClientSecret: mustGetEnv("GOOGLE_CLIENT_SECRET"),
		GoogleRedirectURL:  getEnv("GOOGLE_REDIRECT_URL", "http://localhost:8080/auth/google/callback"),

		FirecrawlAPIKey: mustGetEnv("FIRECRAWL_API_KEY"),

		AnthropicAPIKey: mustGetEnv("ANTHROPIC_API_KEY"),

		ElevenLabsAPIKey:  mustGetEnv("ELEVENLABS_API_KEY"),
		ElevenLabsAgentID: mustGetEnv("ELEVENLABS_AGENT_ID"),

		AWSS3Bucket:    mustGetEnv("AWS_S3_BUCKET"),
		AWSRegion:      getEnv("AWS_REGION", "us-east-1"),
		AWSAccessKeyID: mustGetEnv("AWS_ACCESS_KEY_ID"),
		AWSSecretKey:   mustGetEnv("AWS_SECRET_ACCESS_KEY"),

		FrontendURL: getEnv("FRONTEND_URL", "http://localhost:3000"),
	}
}

func getEnv(key, fallback string) string {
	if val := os.Getenv(key); val != "" {
		return val
	}
	return fallback
}

func mustGetEnv(key string) string {
	val := os.Getenv(key)
	if val == "" {
		log.Fatalf("required env var %s is not set", key)
	}
	return val
}
