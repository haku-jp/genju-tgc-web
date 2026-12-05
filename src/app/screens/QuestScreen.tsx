import { useAppStore } from "../store";

export function QuestScreen() {
  const setScreen = useAppStore((state) => state.setScreen);

  return (
    <section
      style={{
        position: "relative",
        width: "100%",
        height: "100%",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        overflow: "hidden",
        background: "#0b0e14",
        color: "#e8e0d0",
      }}
    >
      <img
        src={`${import.meta.env.BASE_URL}bg/battlefield.webp`}
        alt=""
        aria-hidden="true"
        style={{
          position: "absolute",
          inset: 0,
          width: "100%",
          height: "100%",
          objectFit: "cover",
          opacity: 0.2,
          pointerEvents: "none",
        }}
      />
      <div
        className="g-panel"
        style={{
          position: "relative",
          zIndex: 1,
          width: "min(480px, calc(100% - 36px))",
          padding: "36px 28px",
          display: "grid",
          justifyItems: "center",
          textAlign: "center",
          gap: 16,
          borderColor: "rgba(232, 200, 112, 0.38)",
        }}
      >
        <div style={{ color: "#e8c870", fontSize: 12, fontWeight: 700, letterSpacing: "0.18em" }}>
          GUILD DISPATCH
        </div>
        <h1
          style={{
            margin: 0,
            fontFamily: '"Hiragino Mincho ProN", "Yu Mincho", Georgia, serif',
            fontSize: 32,
          }}
        >
          クエスト
        </h1>
        <p style={{ margin: 0, color: "#9ba8b8", fontSize: 14, lineHeight: 1.65 }}>
          ギルド依頼・ステージ戦モードはリリース前ゲート（S6）で順次解放予定です。
          それまではロビーの「対戦」から 6×6 戦術バトルをお楽しみください。
        </p>
        <button
          type="button"
          className="g-btn"
          style={{ marginTop: 6 }}
          onClick={() => setScreen("lobby")}
        >
          ロビーへ戻る
        </button>
      </div>
    </section>
  );
}
