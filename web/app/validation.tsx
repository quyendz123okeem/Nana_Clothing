"use client";
import { useEffect } from "react";
export default function Validation() {
  useEffect(() => {
    function validate(e: Event) {
      const f = e.target;
      if (!(
        f instanceof HTMLInputElement ||
        f instanceof HTMLSelectElement ||
        f instanceof HTMLTextAreaElement
      ))
        return;
      f.setCustomValidity("");
      if (e.type !== "invalid") return;
      const v = f.validity;
      if (v.valid) return;
      f.setCustomValidity(
        v.valueMissing
          ? "Vui lòng điền thông tin bắt buộc."
          : f.name === "phone"
            ? "Số điện thoại gồm 10 chữ số và bắt đầu bằng 0."
            : f.type === "email"
              ? "Vui lòng nhập địa chỉ email hợp lệ."
              : v.tooShort
                ? "Nội dung chưa đủ độ dài yêu cầu."
                : "Vui lòng kiểm tra lại giá trị đã nhập.",
      );
    }
    const names = ["invalid", "input", "change"];
    names.forEach((k) => document.addEventListener(k, validate, true));
    return () =>
      names.forEach((k) => document.removeEventListener(k, validate, true));
  }, []);
  return null;
}
