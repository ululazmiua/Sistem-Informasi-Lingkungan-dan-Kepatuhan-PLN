package services

import (
	"arsip-kontrol-backend/models/dto/request"
	"arsip-kontrol-backend/models/dto/response"
	"context"
)

type AuthService interface {
	Login(ctx context.Context, req request.UserLoginRequest) (response.LoginResponse, error)
	Me(ctx context.Context, userID string) (response.UserResponse, error)
}
