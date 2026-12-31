package middleware

import (
	"arsip-kontrol-backend/exception"
	"arsip-kontrol-backend/helper"
	"strings"

	"github.com/gofiber/fiber/v2"
)

func AuthMiddleware(ctx *fiber.Ctx) error {
	authHeader := ctx.Get("Authorization")
	if authHeader == "" {
		return exception.NewUnauthorizeError("Token autentikasi tidak ditemukan")
	}

	parts := strings.SplitN(authHeader, " ", 2)
	if len(parts) != 2 || !strings.EqualFold(parts[0], "Bearer") || strings.TrimSpace(parts[1]) == "" {
		return exception.NewUnauthorizeError("Format header Authorization tidak valid")
	}

	claims, err := helper.ParseToken(strings.TrimSpace(parts[1]))
	if err != nil {
		return exception.NewUnauthorizeError("Token tidak valid atau sudah kedaluwarsa")
	}

	ctx.Locals("user", claims)
	return ctx.Next()
}

func RequireRoles(roles ...string) fiber.Handler {
	allowed := make(map[string]bool, len(roles))
	for _, r := range roles {
		allowed[r] = true
	}

	return func(ctx *fiber.Ctx) error {
		claims, ok := ctx.Locals("user").(*helper.JWTClaims)
		if !ok || claims == nil {
			return exception.NewUnauthorizeError("Akses tidak terautentikasi")
		}
		if !allowed[claims.Role] {
			return exception.NewForbiddenError("Anda tidak memiliki izin untuk mengakses fitur ini")
		}
		return ctx.Next()
	}
}

func GetCurrentUser(ctx *fiber.Ctx) *helper.JWTClaims {
	claims, _ := ctx.Locals("user").(*helper.JWTClaims)
	return claims
}
