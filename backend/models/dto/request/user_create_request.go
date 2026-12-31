package request

type UserCreateRequest struct {
	Username string  `json:"username"`
	Password string  `json:"password"`
	Role     string  `json:"role"`
	UnitID   *string `json:"unitId"`
}
