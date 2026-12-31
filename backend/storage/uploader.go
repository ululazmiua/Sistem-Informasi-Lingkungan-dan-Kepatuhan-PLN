package storage

import "context"

type UploadResult struct {
	Path        string
	PublicURL   string
	ContentType string
	Size        int64
}

type Uploader interface {
	Upload(ctx context.Context, objectPath string, data []byte, contentType string) (UploadResult, error)
	Delete(ctx context.Context, objectPath string) error
}
