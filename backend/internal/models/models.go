package models

import (
	"time"

	"github.com/google/uuid"
)

type User struct {
	ID           uuid.UUID  `json:"id" db:"id"`
	Email        string     `json:"email" db:"email"`
	Name         string     `json:"name" db:"name"`
	AvatarURL    *string    `json:"avatar_url,omitempty" db:"avatar_url"`
	GoogleID     *string    `json:"-" db:"google_id"`
	PasswordHash *string    `json:"-" db:"password_hash"`
	DeliveryTime string     `json:"delivery_time" db:"delivery_time"`
	Timezone     string     `json:"timezone" db:"timezone"`
	CreatedAt    time.Time  `json:"created_at" db:"created_at"`
	UpdatedAt    time.Time  `json:"updated_at" db:"updated_at"`
}

type InterestType string

const (
	// Legacy types
	InterestTypePerson  InterestType = "person"
	InterestTypeCompany InterestType = "company"
	InterestTypeTrend   InterestType = "trend"
	InterestTypeCareer  InterestType = "career"
	InterestTypeTopic   InterestType = "topic"
	// Category types
	InterestTypeTechnology   InterestType = "technology"
	InterestTypeBusiness     InterestType = "business"
	InterestTypePolitics     InterestType = "politics"
	InterestTypeScience      InterestType = "science"
	InterestTypeSports       InterestType = "sports"
	InterestTypeEntertainment InterestType = "entertainment"
	InterestTypeHealth       InterestType = "health"
	InterestTypeFinance      InterestType = "finance"
	InterestTypeCulture      InterestType = "culture"
	InterestTypeLocation     InterestType = "location"
)

type Interest struct {
	ID        uuid.UUID    `json:"id" db:"id"`
	UserID    uuid.UUID    `json:"user_id" db:"user_id"`
	Name      string       `json:"name" db:"name"`
	Type      InterestType `json:"type" db:"type"`
	CreatedAt time.Time    `json:"created_at" db:"created_at"`
}

type PodcastStatus string

const (
	PodcastStatusPending    PodcastStatus = "pending"
	PodcastStatusGenerating PodcastStatus = "generating"
	PodcastStatusReady      PodcastStatus = "ready"
	PodcastStatusFailed     PodcastStatus = "failed"
)

type Podcast struct {
	ID           uuid.UUID     `json:"id" db:"id"`
	UserID       uuid.UUID     `json:"user_id" db:"user_id"`
	InterestID   *uuid.UUID    `json:"interest_id,omitempty" db:"interest_id"`
	InterestName string        `json:"interest_name,omitempty" db:"interest_name"`
	Title        string        `json:"title" db:"title"`
	Script       string        `json:"script,omitempty" db:"script"`
	AudioURL     *string       `json:"audio_url,omitempty" db:"audio_url"`
	DurationS    *int          `json:"duration_s,omitempty" db:"duration_s"`
	Category     string        `json:"category,omitempty" db:"category"`
	Status       PodcastStatus `json:"status" db:"status"`
	Sections     string        `json:"sections,omitempty" db:"sections"`
	GeneratedAt  *time.Time    `json:"generated_at,omitempty" db:"generated_at"`
	CreatedAt    time.Time     `json:"created_at" db:"created_at"`
	Articles     []Article     `json:"articles,omitempty" db:"-"`
}

type Article struct {
	ID           uuid.UUID  `json:"id" db:"id"`
	PodcastID    uuid.UUID  `json:"podcast_id" db:"podcast_id"`
	InterestID   *uuid.UUID `json:"interest_id,omitempty" db:"interest_id"`
	InterestName *string    `json:"interest_name,omitempty" db:"interest_name"`
	InterestType *string    `json:"interest_type,omitempty" db:"interest_type"`
	Title        string     `json:"title" db:"title"`
	URL          string     `json:"url" db:"url"`
	Source       *string    `json:"source,omitempty" db:"source"`
	Snippet      *string    `json:"snippet,omitempty" db:"snippet"`
	ImageURL     *string    `json:"image_url,omitempty" db:"image_url"`
	AudioURL     *string    `json:"audio_url,omitempty" db:"audio_url"`
	PublishedAt  *time.Time `json:"published_at,omitempty" db:"published_at"`
	CreatedAt    time.Time  `json:"created_at" db:"created_at"`
}
