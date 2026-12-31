package services

import (
	"arsip-kontrol-backend/helper"
	"arsip-kontrol-backend/models/dto/request"
	"arsip-kontrol-backend/models/dto/response"
	"context"
)

type TaskService interface {
	FindAll(ctx context.Context, currentUser *helper.JWTClaims) ([]response.TaskResponse, error)
	FindByID(ctx context.Context, id string) (response.TaskResponse, error)
	Create(ctx context.Context, currentUser *helper.JWTClaims, req request.TaskCreateRequest) (response.TaskResponse, error)
	UpdateTargetUnits(ctx context.Context, id string, targetUnits []string) error
	Delete(ctx context.Context, id string) error
}
