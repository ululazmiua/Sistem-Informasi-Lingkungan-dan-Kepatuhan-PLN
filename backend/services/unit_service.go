package services

import (
	"arsip-kontrol-backend/models/dto/request"
	"arsip-kontrol-backend/models/dto/response"
	"context"
)

type UnitService interface {
	FindAll(ctx context.Context) ([]response.UnitResponse, error)
	Create(ctx context.Context, req request.UnitCreateRequest) (response.UnitResponse, error)
	Update(ctx context.Context, id string, req request.UnitCreateRequest) (response.UnitResponse, error)
	Delete(ctx context.Context, id string) error
}
