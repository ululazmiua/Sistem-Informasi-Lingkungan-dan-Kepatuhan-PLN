package services

import (
	"arsip-kontrol-backend/helper"
	"arsip-kontrol-backend/models/dto/request"
	"arsip-kontrol-backend/models/dto/response"
	"context"
	"mime/multipart"
)

type SubmissionService interface {
	FindAll(ctx context.Context, currentUser *helper.JWTClaims, unitFilter, statusFilter, scope string) ([]response.SubmissionResponse, error)
	FindByID(ctx context.Context, currentUser *helper.JWTClaims, id string) (response.SubmissionResponse, error)
	Create(ctx context.Context, currentUser *helper.JWTClaims, taskID, unitID string, values map[string]any, files map[string]*multipart.FileHeader) (response.SubmissionResponse, error)
	Resubmit(ctx context.Context, currentUser *helper.JWTClaims, id string, values map[string]any, files map[string]*multipart.FileHeader) (response.SubmissionResponse, error)
	Verify(ctx context.Context, currentUser *helper.JWTClaims, id string, req request.SubmissionVerifyRequest) (response.SubmissionResponse, error)
}
