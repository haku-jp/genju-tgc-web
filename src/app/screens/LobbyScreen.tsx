import { useMemo, useRef, useState, type CSSProperties } from "react";
import { useAppStore, type Screen } from "../store";
import { deckCount, DECK_SIZE } from "../save/deck";
import { useSaveStore } from "../save/store";
import { CARD_BY_ID, type CardDef, type Rarity } from "../../data/cards";
import { CardDetailModal } from "./CardDetailModal";

const RARITY_EDGE: Record<Rarity, string> = {
  I: "#f2e3b3",
  L: "#e8c870",
  R: "#3da9fc",
  S: "#8b97a6",
};

const NAV: { screen: Screen; label: string }[] = [
  { screen: "battle", label: "対戦" },
  { screen: "quest", label: "クエスト" },
  { screen: "collection", label: "コレクション" },
  { screen: "deck", label: "デッキ" },
];

const rootStyle: CSSProperties = {
  position: "relative",
  width: "100%",
  height: "100%",
  display: "flex",
  flexDirection: "column",
  alignItems: "center",
  color: "#e8e0d0",
  overflow: "hidden",
  background: "#0b0e14",
};

export function LobbyScreen() {
  const setScreen = useAppStore((s) => s.setScreen);
  const favoriteGenjuIds = useSaveStore((s) => s.favoriteGenjuIds);
  const decks = useSaveStore((s) => s.decks);
  const activeDeckId = useSaveStore((s) => s.activeDeckId);

  const activeDeck = useMemo(
    () => decks.find((d) => d.id === activeDeckId) ?? decks[0] ?? null,
    [activeDeckId, decks],
  );
  const deckCardsTotal = activeDeck ? deckCount(activeDeck) : 0;

  const favorites = favoriteGenjuIds
    .map((id) => CARD_BY_ID[id])
    .filter((c): c is CardDef => Boolean(c));

  const [idx, setIdx] = useState(0);
  const [detailCard, setDetailCard] = useState<CardDef | null>(null);
  const dragStartX = useRef<number | null>(null);

  const count = favorites.length;
  const activeIndex = count > 0 ? idx % count : 0;
  const active = count > 0 ? favorites[activeIndex] : undefined;

  const go = (dir: number) => {
    if (count === 0) return;
    setIdx((i) => (i + dir + count) % count);
  };

  return (
    <section style={rootStyle}>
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
          opacity: 0.22,
          filter: "brightness(0.78)",
          pointerEvents: "none",
        }}
      />
      <div
        aria-hidden="true"
        style={{
          position: "absolute",
          inset: 0,
          background:
            "radial-gradient(120% 80% at 50% 30%, rgba(232,200,112,0.16), rgba(11,14,20,0.45) 60%)," +
            " radial-gradient(140% 100% at 50% 120%, rgba(61,169,252,0.14), rgba(11,14,20,0.65) 55%)",
          pointerEvents: "none",
        }}
      />

      <header
        style={{
          position: "relative",
          zIndex: 1,
          paddingTop: 18,
          display: "grid",
          justifyItems: "center",
          gap: 6,
          textAlign: "center",
        }}
      >
        <div
          style={{
            fontFamily: '"Hiragino Mincho ProN", "Yu Mincho", Georgia, serif',
            fontWeight: 700,
            fontSize: 24,
            letterSpacing: "0.14em",
            color: "#f7efe0",
          }}
        >
          幻獣保護調査ギルド
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", justifyContent: "center" }}>
          <span style={{ color: "#9ba8b8", fontSize: 12, letterSpacing: "0.1em" }}>ロビー</span>
          {activeDeck && (
            <button
              type="button"
              onClick={() => setScreen("deck")}
              style={{
                border: "1px solid rgba(232, 200, 112, 0.35)",
                borderRadius: 999,
                background: "rgba(16, 22, 34, 0.8)",
                color: "#e8e0d0",
                padding: "4px 12px",
                fontSize: 12,
                fontWeight: 700,
                cursor: "pointer",
              }}
            >
              使用デッキ: <span style={{ color: "#e8c870" }}>{activeDeck.name}</span> ({deckCardsTotal}/{DECK_SIZE})
            </button>
          )}
        </div>
      </header>

      {/* 主役の幻獣（お気に入り・スワイプ切替・タップで詳細） */}
      <div
        style={{
          position: "relative",
          zIndex: 1,
          flex: 1,
          width: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          gap: 20,
          minHeight: 0,
        }}
        onPointerDown={(e) => {
          dragStartX.current = e.clientX;
        }}
        onPointerUp={(e) => {
          if (dragStartX.current === null) return;
          const dx = e.clientX - dragStartX.current;
          dragStartX.current = null;
          if (dx > 40) go(-1);
          else if (dx < -40) go(1);
        }}
      >
        {count > 1 && (
          <button
            type="button"
            aria-label="前へ"
            className="g-btn g-btn--ghost"
            style={arrowStyle}
            onClick={() => go(-1)}
          >
            ‹
          </button>
        )}

        {active ? (
          <FeaturedGenju card={active} onInspect={() => setDetailCard(active)} />
        ) : (
          <div style={{ color: "#8b97a6" }}>お気に入りの幻獣が未設定です</div>
        )}

        {count > 1 && (
          <button
            type="button"
            aria-label="次へ"
            className="g-btn g-btn--ghost"
            style={arrowStyle}
            onClick={() => go(1)}
          >
            ›
          </button>
        )}
      </div>

      {count > 1 && (
        <div style={{ position: "relative", zIndex: 1, display: "flex", gap: 8, marginBottom: 12 }}>
          {favorites.map((c, i) => (
            <button
              key={c.id}
              type="button"
              aria-label={c.name}
              onClick={() => setIdx(i)}
              style={{
                width: i === activeIndex ? 22 : 9,
                height: 9,
                padding: 0,
                border: "none",
                borderRadius: 999,
                cursor: "pointer",
                transition: "width 160ms ease, background 160ms ease",
                background: i === activeIndex ? "#e8c870" : "rgba(232,224,208,0.3)",
              }}
            />
          ))}
        </div>
      )}

      <nav
        style={{
          position: "relative",
          zIndex: 1,
          width: "100%",
          display: "flex",
          gap: 12,
          justifyContent: "center",
          flexWrap: "wrap",
          padding: "14px 16px calc(18px + env(safe-area-inset-bottom))",
          background: "rgba(13, 18, 28, 0.78)",
          borderTop: "1px solid rgba(72, 92, 124, 0.45)",
          backdropFilter: "blur(8px)",
        }}
      >
        {NAV.map((n) => (
          <button
            key={n.screen}
            type="button"
            onClick={() => setScreen(n.screen)}
            className={n.screen === "battle" ? "g-btn g-btn--primary" : "g-btn"}
            style={{ minWidth: 124, minHeight: 46 }}
          >
            {n.label}
          </button>
        ))}
      </nav>

      {detailCard && <CardDetailModal card={detailCard} onClose={() => setDetailCard(null)} />}
    </section>
  );
}

function FeaturedGenju({ card, onInspect }: { card: CardDef; onInspect(): void }) {
  const edge = RARITY_EDGE[card.rarity];
  return (
    <button
      type="button"
      onClick={onInspect}
      title={`${card.name}の詳細を表示`}
      style={{
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        gap: 10,
        minHeight: 0,
        background: "transparent",
        border: "none",
        color: "#e8e0d0",
        cursor: "pointer",
      }}
    >
      <div
        className="g-card-tile"
        style={{
          position: "relative",
          height: "min(52vh, 390px)",
          aspectRatio: "2 / 3",
          borderRadius: 14,
          border: `2px solid ${edge}`,
          boxShadow: `0 0 32px ${edge}44, 0 18px 44px rgba(0,0,0,0.6)`,
          overflow: "hidden",
          background: "#141a24",
        }}
      >
        {card.art ? (
          <img
            src={card.fullArt ?? card.art}
            alt={card.name}
            draggable={false}
            style={{ width: "100%", height: "100%", objectFit: "cover", userSelect: "none", display: "block" }}
          />
        ) : (
          <div
            style={{
              width: "100%",
              height: "100%",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              color: "#8b97a6",
            }}
          >
            No Art
          </div>
        )}
        <span
          style={{
            position: "absolute",
            right: 8,
            bottom: 8,
            padding: "3px 9px",
            borderRadius: 999,
            background: "rgba(10, 14, 22, 0.78)",
            border: "1px solid rgba(232, 200, 112, 0.4)",
            color: "#e8e0d0",
            fontSize: 11,
            fontWeight: 700,
          }}
        >
          タップで詳細
        </span>
      </div>
      <div style={{ textAlign: "center" }}>
        <div
          style={{
            fontFamily: '"Hiragino Mincho ProN", "Yu Mincho", Georgia, serif',
            fontWeight: 700,
            fontSize: 24,
            color: "#f7efe0",
          }}
        >
          {card.name}
        </div>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 8, marginTop: 4 }}>
          {card.subtype && <span style={{ color: "#9ba8b8", fontSize: 13 }}>{card.subtype}</span>}
          {card.type === "genju" && (
            <span
              style={{
                borderRadius: 999,
                padding: "2px 8px",
                background: "rgba(20, 26, 38, 0.85)",
                border: "1px solid rgba(68, 86, 114, 0.7)",
                fontSize: 12,
                fontWeight: 700,
                color: "#e8c870",
              }}
            >
              Cost {card.cost} ・ {card.attack}/{card.health}
            </span>
          )}
        </div>
      </div>
    </button>
  );
}

const arrowStyle: CSSProperties = {
  minWidth: 44,
  width: 44,
  minHeight: 44,
  height: 44,
  padding: 0,
  borderRadius: "50%",
  fontSize: 22,
  flex: "0 0 auto",
};
