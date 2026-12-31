package services

import (
	"arsip-kontrol-backend/models/dto/request"
	"arsip-kontrol-backend/models/dto/response"
	"context"
)

type UserService interface {
	FindAllEmployees(ctx context.Context) ([]response.UserResponse, error)
	Create(ctx context.Context, req request.UserCreateRequest) (response.UserResponse, error)
	Update(ctx context.Context, id string, req request.UserUpdateRequest) (response.UserResponse, error)
	ResetPassword(ctx context.Context, id, password string) error
	Delete(ctx context.Context, id string) error
}
