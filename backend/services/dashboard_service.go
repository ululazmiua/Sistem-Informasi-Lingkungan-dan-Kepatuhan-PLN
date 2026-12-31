package services

import (
	"arsip-kontrol-backend/helper"
	"arsip-kontrol-backend/models/dto/response"
	"context"
)

type DashboardService interface {
	GetSummary(ctx context.Context, currentUser *helper.JWTClaims) (response.DashboardSummaryResponse, error)
	GetChartSeries(ctx context.Context, currentUser *helper.JWTClaims, mode, unitFilter string) ([]response.ChartPointResponse, error)
}
