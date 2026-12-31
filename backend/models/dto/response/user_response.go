package response

type UserResponse struct {
	ID       string  `json:"id"`
	Name     string  `json:"name"`
	Username string  `json:"username"`
	Role     string  `json:"role"`
	UnitID   *string `json:"unitId"`
	UnitCode string  `json:"unitCode,omitempty"`
	UnitName string  `json:"unitName,omitempty"`
	Active   bool    `json:"active"`
}
