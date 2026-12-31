package services

import (
	"arsip-kontrol-backend/exception"
	"arsip-kontrol-backend/helper"
	"arsip-kontrol-backend/models/domain"
	"arsip-kontrol-backend/models/dto/request"
	"arsip-kontrol-backend/models/dto/response"
	"arsip-kontrol-backend/repository"
	"context"
	"database/sql"
	"errors"
	"strings"

	"golang.org/x/crypto/bcrypt"
)

type UserServiceImpl struct {
	DB       *sql.DB
	UserRepo repository.UserRepository
	UnitRepo repository.UnitRepository
}

func NewUserService(db *sql.DB, userRepo repository.UserRepository, unitRepo repository.UnitRepository) UserService {
	return &UserServiceImpl{DB: db, UserRepo: userRepo, UnitRepo: unitRepo}
}

func (s *UserServiceImpl) FindAllEmployees(ctx context.Context) ([]response.UserResponse, error) {
	list, err := s.UserRepo.FindAllEmployees(ctx, s.DB)
	if err != nil {
		return nil, err
	}
	res := make([]response.UserResponse, 0, len(list))
	for _, item := range list {
		res = append(res, helper.ToUserResponse(item.User, item.UnitCode, item.UnitName))
	}
	return res, nil
}

func (s *UserServiceImpl) Create(ctx context.Context, req request.UserCreateRequest) (response.UserResponse, error) {
	username := strings.ToLower(strings.TrimSpace(req.Username))
	password := req.Password
	role := strings.TrimSpace(req.Role)

	if username == "" || password == "" {
		return response.UserResponse{}, exception.NewBadRequestError("Username dan kata sandi wajib diisi")
	}
	if strings.ContainsAny(username, " \t\n") {
		return response.UserResponse{}, exception.NewBadRequestError("Username tidak boleh mengandung spasi")
	}
	if len(password) < 6 {
		return response.UserResponse{}, exception.NewBadRequestError("Kata sandi minimal 6 karakter")
	}
	if role != "verifikator" && role != "staf" {
		return response.UserResponse{}, exception.NewBadRequestError("Peran harus Verifikator atau Admin")
	}
	if req.UnitID == nil || strings.TrimSpace(*req.UnitID) == "" {
		return response.UserResponse{}, exception.NewBadRequestError("Unit penempatan wajib dipilih")
	}

	if _, err := s.UserRepo.FindByUsername(ctx, s.DB, username); err == nil {
		return response.UserResponse{}, exception.NewEmailAlreadyExistError("Username sudah terdaftar")
	}

	unit, err := s.UnitRepo.FindByID(ctx, s.DB, *req.UnitID)
	if err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			return response.UserResponse{}, exception.NewNotFoundError("Unit penempatan tidak ditemukan")
		}
		return response.UserResponse{}, err
	}

	hash, err := bcrypt.GenerateFromPassword([]byte(password), bcrypt.DefaultCost)
	if err != nil {
		return response.UserResponse{}, err
	}

	user := domain.User{
		ID:           helper.GenerateID("USR"),
		Name:         username,
		Username:     username,
		PasswordHash: string(hash),
		Role:         role,
		UnitID:       &unit.ID,
		Active:       true,
	}
	if err := s.UserRepo.Create(ctx, s.DB, user); err != nil {
		return response.UserResponse{}, err
	}
	return helper.ToUserResponse(user, unit.Code, unit.Name), nil
}

func (s *UserServiceImpl) Update(ctx context.Context, id string, req request.UserUpdateRequest) (response.UserResponse, error) {
	found, err := s.UserRepo.FindByID(ctx, s.DB, id)
	if err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			return response.UserResponse{}, exception.NewNotFoundError("Akun karyawan tidak ditemukan")
		}
		return response.UserResponse{}, err
	}
	if found.User.Role == "master" {
		return response.UserResponse{}, exception.NewForbiddenError("Akun Master Pusat tidak dapat diubah melalui menu ini")
	}

	u := found.User
	unitCode := found.UnitCode
	unitName := found.UnitName

	if req.Name != nil && strings.TrimSpace(*req.Name) != "" {
		u.Name = strings.TrimSpace(*req.Name)
	}
	if req.Username != nil {
		username := strings.ToLower(strings.TrimSpace(*req.Username))
		if username == "" {
			return response.UserResponse{}, exception.NewBadRequestError("Username wajib diisi")
		}
		if strings.ContainsAny(username, " \t\n") {
			return response.UserResponse{}, exception.NewBadRequestError("Username tidak boleh mengandung spasi")
		}
		if len([]rune(username)) > 120 {
			return response.UserResponse{}, exception.NewBadRequestError("Username maksimal 120 karakter")
		}
		if !strings.EqualFold(username, u.Username) {
			other, err := s.UserRepo.FindByUsername(ctx, s.DB, username)
			if err == nil && other.User.ID != u.ID {
				return response.UserResponse{}, exception.NewEmailAlreadyExistError("Username sudah terdaftar")
			}
			if err != nil && !errors.Is(err, sql.ErrNoRows) {
				return response.UserResponse{}, err
			}
			u.Username = username
			u.Name = username
		}
	}
	if req.Role != nil {
		if *req.Role != "verifikator" && *req.Role != "staf" {
			return response.UserResponse{}, exception.NewBadRequestError("Peran tidak valid")
		}
		u.Role = *req.Role
	}
	if req.UnitID != nil && strings.TrimSpace(*req.UnitID) != "" {
		unit, err := s.UnitRepo.FindByID(ctx, s.DB, *req.UnitID)
		if err != nil {
			if errors.Is(err, sql.ErrNoRows) {
				return response.UserResponse{}, exception.NewNotFoundError("Unit tidak ditemukan")
			}
			return response.UserResponse{}, err
		}
		u.UnitID = &unit.ID
		unitCode = unit.Code
		unitName = unit.Name
	}
	if req.Active != nil {
		u.Active = *req.Active
	}

	if err := s.UserRepo.Update(ctx, s.DB, u); err != nil {
		return response.UserResponse{}, err
	}
	return helper.ToUserResponse(u, unitCode, unitName), nil
}

func (s *UserServiceImpl) Delete(ctx context.Context, id string) error {
	found, err := s.UserRepo.FindByID(ctx, s.DB, id)
	if err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			return exception.NewNotFoundError("Akun tidak ditemukan")
		}
		return err
	}
	if found.User.Role == "master" {
		return exception.NewForbiddenError("Akun Master Pusat tidak dapat dihapus")
	}
	return s.UserRepo.Delete(ctx, s.DB, id)
}

func (s *UserServiceImpl) ResetPassword(ctx context.Context, id, password string) error {
	if len(password) < 6 {
		return exception.NewBadRequestError("Kata sandi minimal 6 karakter")
	}
	if len(password) > 72 {
		return exception.NewBadRequestError("Kata sandi maksimal 72 karakter")
	}
	if _, err := s.UserRepo.FindByID(ctx, s.DB, id); err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			return exception.NewNotFoundError("Akun tidak ditemukan")
		}
		return err
	}
	hash, err := bcrypt.GenerateFromPassword([]byte(password), bcrypt.DefaultCost)
	if err != nil {
		return err
	}
	return s.UserRepo.UpdatePassword(ctx, s.DB, id, string(hash))
}
