// Chuẩn hoá chuỗi để tìm kiếm tiếng Việt: bỏ dấu, đ → d, chữ thường.
// Dùng chung main (lọc profile) và renderer (lọc tại chỗ). Hàm thuần, không phụ thuộc Electron.

export function normalizeSearch(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .replace(/[đĐ]/g, 'd')
    .toLocaleLowerCase('vi')
    .trim()
}

/** true nếu một trong các trường chứa từ khoá (không phân biệt hoa thường, dấu). */
export function matchesSearch(query: string, ...fields: string[]): boolean {
  const needle = normalizeSearch(query)
  if (needle === '') return true
  return fields.some((field) => normalizeSearch(field).includes(needle))
}
