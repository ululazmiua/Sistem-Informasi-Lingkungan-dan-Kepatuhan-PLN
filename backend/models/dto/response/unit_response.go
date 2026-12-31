package response

type UnitResponse struct {
	ID          string  `json:"id"`
	Code        string  `json:"code"`
	Name        string  `json:"name"`
	Level       string  `json:"level"`
	ParentID    *string `json:"parentId"`
	Location    string  `json:"location"`
	MemberCount int     `json:"memberCount"`
}
