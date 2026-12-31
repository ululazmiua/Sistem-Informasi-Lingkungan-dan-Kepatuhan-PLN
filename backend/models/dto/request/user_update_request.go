package request

type UserUpdateRequest struct {
	Name     *string `json:"name,omitempty"`
	Username *string `json:"username,omitempty"`
	Role     *string `json:"role,omitempty"`
	UnitID   *string `json:"unitId,omitempty"`
	Active   *bool   `json:"active,omitempty"`
}

type UserPasswordRequest struct {
	Password string `json:"password"`
}
