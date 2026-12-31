package app

import (
	"arsip-kontrol-backend/exception"
	"os"
	"strings"

	"github.com/gofiber/fiber/v2"
	"github.com/gofiber/fiber/v2/middleware/cors"
	"github.com/gofiber/fiber/v2/middleware/logger"
	"github.com/gofiber/fiber/v2/middleware/recover"
)

func NewServer() *fiber.App {
	app := fiber.New(fiber.Config{
		AppName:      "PLN.KONTROL API",
		BodyLimit:    20 * 1024 * 1024, // 20 MB untuk upload lampiran
		ErrorHandler: exception.ErrorHandler,
	})

	app.Use(recover.New())
	app.Use(logger.New())

	origins := os.Getenv("FRONTEND_ORIGIN")
	if strings.TrimSpace(origins) == "" {
		origins = "http://localhost:5173"
	}

	app.Use(cors.New(cors.Config{
		AllowOrigins:     origins,
		AllowHeaders:     "Origin, Content-Type, Accept, Authorization",
		AllowMethods:     "GET, POST, PUT, PATCH, DELETE, OPTIONS",
		AllowCredentials: false,
	}))

	return app
}
