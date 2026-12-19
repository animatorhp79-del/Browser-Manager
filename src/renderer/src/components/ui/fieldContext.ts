import { createContext, useContext } from 'react'

// Field cấp id cho Input/Textarea/Select bên trong để <label> tự nối với control
// (bấm nhãn là focus, trình đọc màn hình đọc đúng tên). Mỗi Field chỉ bọc 1 control.
export const FieldIdContext = createContext<string | undefined>(undefined)

export function useFieldId(): string | undefined {
  return useContext(FieldIdContext)
}
