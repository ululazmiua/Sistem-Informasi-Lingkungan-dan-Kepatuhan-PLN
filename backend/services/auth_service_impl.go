package services

import (
	"arsip-kontrol-backend/exception"
	"arsip-kontrol-backend/helper"
	"arsip-kontrol-backend/models/dto/request"
	"arsip-kontrol-backend/models/dto/response"
	"arsip-kontrol-backend/repository"
	"context"
	"database/sql"
	"errors"
	"strings"

	"golang.org/x/crypto/bcrypt"
)

type AuthServiceImpl struct {
	DB       *sql.DB
	UserRepo repository.UserRepository
}

func NewAuthService(db *sql.DB, userRepo repository.UserRepository) AuthService {
	return &AuthServiceImpl{DB: db, UserRepo: userRepo}
}

func (s *AuthServiceImpl) Login(ctx context.Context, req request.UserLoginRequest) (response.LoginResponse, error) {
	username := strings.TrimSpace(strings.ToLower(req.Username))
	password := req.Password
	if username == "" || password == "" {
		return response.LoginResponse{}, exception.NewBadRequestError("Username dan kata sandi wajib diisi")
	}

	found, err := s.UserRepo.FindByUsername(ctx, s.DB, username)
	if err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			return response.LoginResponse{}, exception.NewInvalidEmailPasswordError("Username atau kata sandi tidak sesuai")
		}
		return response.LoginResponse{}, err
	}

	if err := bcrypt.CompareHashAndPassword([]byte(found.User.PasswordHash), []byte(password)); err != nil {
		return response.LoginResponse{}, exception.NewInvalidEmailPasswordError("Username atau kata sandi tidak sesuai")
	}

	if !found.User.Active {
		return response.LoginResponse{}, exception.NewForbiddenError("Akun Anda sedang dinonaktifkan oleh Master Pusat. Hubungi administrator.")
	}

	// Nama lengkap tidak dipakai lagi, laporan mencatat username sebagai pengirim/verifikator
	token, err := helper.GenerateToken(found.User.ID, found.User.Username, found.User.Username, found.User.Role, found.User.UnitID)
	if err != nil {
		return response.LoginResponse{}, exception.NewCustomInternalServerError("Gagal membuat token autentikasi")
	}

	return response.LoginResponse{
		Token: token,
		User:  helper.ToUserResponse(found.User, found.UnitCode, found.UnitName),
	}, nil
}

func (s *AuthServiceImpl) Me(ctx context.Context, userID string) (response.UserResponse, error) {
	found, err := s.UserRepo.FindByID(ctx, s.DB, userID)
	if err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			return response.UserResponse{}, exception.NewNotFoundError("Akun tidak ditemukan")
		}
		return response.UserResponse{}, err
	}
	return helper.ToUserResponse(found.User, found.UnitCode, found.UnitName), nil
}
