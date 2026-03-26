run:
	go run ./cmd/server

build:
	go build -o bin/server ./cmd/server

tidy:
	go mod tidy

migrate:
	for f in migrations/*.sql; do psql $(DATABASE_URL) -f $$f; done

.PHONY: run build tidy migrate
