import type { CSSProperties } from "react";

export const screenStyle: CSSProperties = {
  width: "100%",
  height: "100%",
  display: "flex",
  flexDirection: "column",
  alignItems: "center",
  justifyContent: "center",
  gap: 24,
  background: "#0b0e14",
  color: "#e8e0d0",
};

export const buttonStyle: CSSProperties = {
  minWidth: 144,
  minHeight: 42,
  padding: "0 18px",
  borderRadius: 10,
  border: "1px solid rgba(104, 134, 174, 0.65)",
  background: "linear-gradient(180deg, #1d283b 0%, #111825 100%)",
  color: "#e8e0d0",
  font: "700 15px 'Hiragino Kaku Gothic ProN', 'Yu Gothic', system-ui, sans-serif",
  boxShadow: "inset 0 1px 0 rgba(255,255,255,0.16), 0 4px 14px rgba(0,0,0,0.42)",
  cursor: "pointer",
};
