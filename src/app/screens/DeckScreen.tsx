import { useEffect, useMemo, useState, type CSSProperties } from "react";
import { CARD_BY_ID, CARDS, type CardDef, type Rarity } from "../../data/cards";
import { isCardImplementedInBattle } from "../../game/catalogToCore";
import { DECK_SIZE, deckCount, validateDeck } from "../save/deck";
import { useSaveStore } from "../save/store";
import type { Deck, DeckEntry } from "../save/types";
import { useAppStore } from "../store";
import { CardDetailModal, CardPreviewBody, RARITY_BORDER } from "./CardDetailModal";

const COPY_LIMIT: Record<Rarity, number> = {
  S: 3,
  R: 2,
  L: 1,
  I: 1,
};

const DECK_TOTAL_LIMIT: Partial<Record<Rarity, number>> = {
  I: 1,
  L: 3,
};

const detailButtonStyle: CSSProperties = {
  height: 28,
  padding: "0 9px",
  border: "1px solid rgba(104, 134, 174, 0.5)",
  borderRadius: 6,
  background: "linear-gradient(180deg, #1b2638 0%, #111825 100%)",
  color: "#e8c870",
  font: "700 11px 'Hiragino Kaku Gothic ProN', 'Yu Gothic', system-ui, sans-serif",
  cursor: "pointer",
};

export function DeckScreen() {
  const setScreen = useAppStore((state) => state.setScreen);
  const decks = useSaveStore((state) => state.decks);
  const activeDeckId = useSaveStore((state) => state.activeDeckId);
  const collection = useSaveStore((state) => state.collection);
  const createDeck = useSaveStore((state) => state.createDeck);
  const setActiveDeck = useSaveStore((state) => state.setActiveDeck);
  const setDeckCards = useSaveStore((state) => state.setDeckCards);

  const deck = decks.find((entry) => entry.id === activeDeckId) ?? decks[0] ?? null;

  useEffect(() => {
    if (deck) {
      if (deck.id !== activeDeckId) {
        setActiveDeck(deck.id);
      }
      return;
    }

    const deckId = createDeck("ギルド標準デッキ");
    setActiveDeck(deckId);
  }, [activeDeckId, createDeck, deck, setActiveDeck]);

  const validation = useMemo(() => (deck ? validateDeck(deck, collection) : null), [collection, deck]);
  const totalCount = deck ? deckCount(deck) : 0;
  const ownedCards = useMemo(() => CARDS.filter((card) => (collection[card.id] ?? 0) > 0), [collection]);

  const [hoveredCardId, setHoveredCardId] = useState<string | null>(null);
  const [pinnedCardId, setPinnedCardId] = useState<string | null>(null);
  const [modalCard, setModalCard] = useState<CardDef | null>(null);

  const activePreviewId =
    hoveredCardId ?? pinnedCardId ?? deck?.cards[0]?.cardId ?? ownedCards[0]?.id ?? null;
  const activePreviewCard = activePreviewId ? CARD_BY_ID[activePreviewId] ?? null : null;

  const manaCurve = useMemo(() => {
    const buckets = [0, 0, 0, 0, 0, 0, 0]; // 1..6, 7+
    if (!deck) {
      return buckets;
    }
    for (const entry of deck.cards) {
      const card = CARD_BY_ID[entry.cardId];
      if (!card) {
        continue;
      }
      const bucketIdx = Math.max(0, Math.min(6, card.cost - 1));
      buckets[bucketIdx] += entry.count;
    }
    return buckets;
  }, [deck]);

  const updateCards = (nextCards: DeckEntry[]) => {
    if (!deck) {
      return;
    }
    setDeckCards(deck.id, normalizeEntries(nextCards));
  };

  const canAddCard = (cardId: string) => {
    if (!deck) {
      return false;
    }
    return canAddToDeck(deck, collection, cardId);
  };

  const addCard = (cardId: string) => {
    if (!deck || !canAddCard(cardId)) {
      return;
    }

    setPinnedCardId(cardId);
    const existing = deck.cards.find((entry) => entry.cardId === cardId);
    const nextCards = existing
      ? deck.cards.map((entry) => (entry.cardId === cardId ? { ...entry, count: entry.count + 1 } : entry))
      : [...deck.cards, { cardId, count: 1 }];

    updateCards(nextCards);
  };

  const removeCard = (cardId: string) => {
    if (!deck) {
      return;
    }

    setPinnedCardId(cardId);
    updateCards(
      deck.cards.map((entry) => (entry.cardId === cardId ? { ...entry, count: entry.count - 1 } : entry)),
    );
  };

  return (
    <section
      style={{
        position: "relative",
        width: "100%",
        height: "100%",
        background:
          "radial-gradient(120% 80% at 50% 0%, rgba(232,200,112,0.07), rgba(11,14,20,0) 55%), #0b0e14",
        color: "#e8e0d0",
        display: "flex",
        flexDirection: "column",
        gap: 14,
        padding: 18,
        boxSizing: "border-box",
        overflow: "hidden",
      }}
    >
      <header
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 14,
          flexWrap: "wrap",
        }}
      >
        <div style={{ display: "grid", gap: 5 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
            <h1
              style={{
                margin: 0,
                fontFamily: '"Hiragino Mincho ProN", "Yu Mincho", Georgia, serif',
                fontSize: 28,
                lineHeight: 1.1,
                color: "#f7efe0",
              }}
            >
              デッキ構築
            </h1>
            {deck && (
              <span
                style={{
                  border: "1px solid rgba(68, 86, 114, 0.7)",
                  borderRadius: 999,
                  background: "rgba(12, 17, 27, 0.85)",
                  padding: "4px 12px",
                  color: "#a7b4c4",
                  fontSize: 13,
                  fontWeight: 700,
                }}
              >
                {deck.name}
              </span>
            )}
            <span style={{ color: "#e8c870", fontSize: 18, fontWeight: 900 }}>
              {totalCount}/{DECK_SIZE}
            </span>
            {validation && (
              <span
                style={{
                  border: `1px solid ${validation.ok ? "#3ea36e" : "#d65d5d"}`,
                  borderRadius: 999,
                  background: validation.ok ? "rgba(47,111,79,0.24)" : "rgba(199,80,80,0.18)",
                  color: validation.ok ? "#9fe6b0" : "#ffb1a8",
                  padding: "4px 11px",
                  fontSize: 12,
                  fontWeight: 800,
                }}
              >
                {validation.ok ? "有効" : "無効"}
              </span>
            )}
          </div>
          {validation && !validation.ok && (
            <ul
              style={{
                margin: 0,
                paddingLeft: 18,
                color: "#ffb1a8",
                fontSize: 12,
                lineHeight: 1.45,
              }}
            >
              {validation.errors.map((error) => (
                <li key={error}>{error}</li>
              ))}
            </ul>
          )}
        </div>
        <button type="button" className="g-btn" onClick={() => setScreen("lobby")}>
          ロビーへ戻る
        </button>
      </header>

      <div className="g-deck-grid">
        <DeckPane
          deck={deck}
          manaCurve={manaCurve}
          activeCardId={activePreviewCard?.id ?? null}
          canAddCard={canAddCard}
          onAdd={addCard}
          onRemove={removeCard}
          onHover={setHoveredCardId}
          onPreview={(card) => {
            setPinnedCardId(card.id);
            setModalCard(card);
          }}
        />
        <CollectionPane
          cards={ownedCards}
          collection={collection}
          activeCardId={activePreviewCard?.id ?? null}
          canAddCard={canAddCard}
          onAdd={addCard}
          onHover={setHoveredCardId}
          onPreview={(card) => {
            setPinnedCardId(card.id);
            setModalCard(card);
          }}
        />
        <PreviewPane card={activePreviewCard} onOpenModal={() => activePreviewCard && setModalCard(activePreviewCard)} />
      </div>

      {modalCard && <CardDetailModal card={modalCard} onClose={() => setModalCard(null)} />}
    </section>
  );
}

function DeckPane({
  deck,
  manaCurve,
  activeCardId,
  canAddCard,
  onAdd,
  onRemove,
  onHover,
  onPreview,
}: {
  deck: Deck | null;
  manaCurve: number[];
  activeCardId: string | null;
  canAddCard(cardId: string): boolean;
  onAdd(cardId: string): void;
  onRemove(cardId: string): void;
  onHover(cardId: string | null): void;
  onPreview(card: CardDef): void;
}) {
  const maxBucket = Math.max(1, ...manaCurve);

  return (
    <section
      className="g-panel"
      style={{ minHeight: 0, display: "grid", gridTemplateRows: "auto auto 1fr", overflow: "hidden" }}
    >
      <PanelHeader title="デッキ" subtitle="編集中の30枚（ホバーでプレビュー）" />

      {/* Compact Mana Curve Strip */}
      <div
        style={{
          padding: "8px 14px",
          borderBottom: "1px solid rgba(53, 70, 96, 0.55)",
          background: "rgba(10, 14, 22, 0.55)",
          display: "grid",
          gridTemplateColumns: "repeat(7, 1fr)",
          gap: 6,
          alignItems: "end",
        }}
      >
        {manaCurve.map((count, idx) => {
          const pct = Math.round((count / maxBucket) * 100);
          return (
            <div key={idx} style={{ display: "grid", justifyItems: "center", gap: 2 }}>
              <span style={{ fontSize: 10, color: count > 0 ? "#9fe6b0" : "#5e6c80", fontWeight: 700 }}>
                {count}
              </span>
              <div
                style={{
                  width: "100%",
                  height: 22,
                  borderRadius: 4,
                  background: "rgba(21, 30, 46, 0.9)",
                  display: "flex",
                  alignItems: "flex-end",
                  overflow: "hidden",
                }}
              >
                <div
                  style={{
                    width: "100%",
                    height: `${count > 0 ? Math.max(18, pct) : 0}%`,
                    background: "linear-gradient(180deg, #52b8ff 0%, #2674bc 100%)",
                    borderRadius: 3,
                  }}
                />
              </div>
              <span style={{ fontSize: 10, color: "#8b97a6", fontWeight: 700 }}>
                {idx === 6 ? "7+" : idx + 1}
              </span>
            </div>
          );
        })}
      </div>

      <div style={{ minHeight: 0, overflowY: "auto", padding: 12, display: "grid", gap: 8, alignContent: "start" }}>
        {!deck || deck.cards.length === 0 ? (
          <p style={{ margin: 0, color: "#8b97a6", fontSize: 14 }}>コレクションからカードを追加してください。</p>
        ) : (
          deck.cards.map((entry) => {
            const card = CARD_BY_ID[entry.cardId];
            if (!card) {
              return null;
            }
            const isHighlighted = activeCardId === card.id;

            return (
              <div
                key={entry.cardId}
                onMouseEnter={() => onHover(card.id)}
                onMouseLeave={() => onHover(null)}
                onFocus={() => onHover(card.id)}
                style={{
                  display: "grid",
                  gridTemplateColumns: "32px 1fr auto auto auto auto",
                  alignItems: "center",
                  gap: 6,
                  minHeight: 46,
                  border: `1px solid ${isHighlighted ? "#e8c870" : RARITY_BORDER[card.rarity]}`,
                  borderRadius: 9,
                  background: isHighlighted ? "#182234" : "#0c111b",
                  padding: "6px 8px",
                  transition: "border-color 120ms ease, background 120ms ease",
                }}
              >
                <CostBadge cost={card.cost} />
                <button
                  type="button"
                  onClick={() => onPreview(card)}
                  title={`${card.name}の詳細を表示`}
                  style={{
                    minWidth: 0,
                    background: "transparent",
                    border: "none",
                    padding: 0,
                    textAlign: "left",
                    color: "#f7efe0",
                    cursor: "pointer",
                  }}
                >
                  <div
                    style={{
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                      whiteSpace: "nowrap",
                      fontSize: 14,
                      fontWeight: 800,
                    }}
                  >
                    {card.name}
                  </div>
                  <div style={{ color: "#8b97a6", fontSize: 11 }}>
                    {card.rarity}
                    {card.type === "genju" ? ` ・ ${card.attack}/${card.health}` : ""}
                    {!isCardImplementedInBattle(card.id) && (
                      <span style={{ color: "#e8c870", marginLeft: 6 }}>※効果準備中</span>
                    )}
                  </div>
                </button>
                <button
                  type="button"
                  style={detailButtonStyle}
                  onClick={() => onPreview(card)}
                  title={`${card.name}を拡大`}
                >
                  詳細
                </button>
                <strong style={{ color: "#e8c870", minWidth: 26, textAlign: "right", fontSize: 13 }}>
                  x{entry.count}
                </strong>
                <SmallButton label="−" title={`${card.name}を1枚減らす`} onClick={() => onRemove(entry.cardId)} />
                <SmallButton
                  label="＋"
                  title={`${card.name}を1枚増やす`}
                  disabled={!canAddCard(entry.cardId)}
                  onClick={() => onAdd(entry.cardId)}
                />
              </div>
            );
          })
        )}
      </div>
    </section>
  );
}

function CollectionPane({
  cards,
  collection,
  activeCardId,
  canAddCard,
  onAdd,
  onHover,
  onPreview,
}: {
  cards: CardDef[];
  collection: Record<string, number>;
  activeCardId: string | null;
  canAddCard(cardId: string): boolean;
  onAdd(cardId: string): void;
  onHover(cardId: string | null): void;
  onPreview(card: CardDef): void;
}) {
  return (
    <section
      className="g-panel"
      style={{ minHeight: 0, display: "grid", gridTemplateRows: "auto 1fr", overflow: "hidden" }}
    >
      <PanelHeader title="コレクション" subtitle="クリックで追加・詳細で拡大" />
      <div
        style={{
          minHeight: 0,
          overflowY: "auto",
          padding: 12,
          display: "grid",
          gridTemplateColumns: "repeat(auto-fill, minmax(210px, 1fr))",
          gap: 10,
          alignContent: "start",
        }}
      >
        {cards.map((card) => {
          const canAdd = canAddCard(card.id);
          const isHighlighted = activeCardId === card.id;

          return (
            <div
              key={card.id}
              className="g-card-tile"
              onMouseEnter={() => onHover(card.id)}
              onMouseLeave={() => onHover(null)}
              style={{
                position: "relative",
                border: `1px solid ${isHighlighted ? "#e8c870" : RARITY_BORDER[card.rarity]}`,
                borderRadius: 10,
                background: isHighlighted ? "#182234" : "#0c111b",
                display: "grid",
                gridTemplateColumns: "1fr auto",
                alignItems: "center",
                gap: 8,
                padding: 9,
                minHeight: 80,
              }}
            >
              <button
                type="button"
                disabled={!canAdd}
                onClick={() => onAdd(card.id)}
                onFocus={() => onHover(card.id)}
                style={{
                  background: "transparent",
                  border: "none",
                  padding: 0,
                  color: "#e8e0d0",
                  cursor: canAdd ? "pointer" : "not-allowed",
                  opacity: canAdd ? 1 : 0.48,
                  display: "grid",
                  gridTemplateColumns: "52px 1fr",
                  alignItems: "center",
                  gap: 10,
                  textAlign: "left",
                  minWidth: 0,
                }}
              >
                <CardThumb card={card} />
                <div style={{ minWidth: 0, display: "grid", gap: 4 }}>
                  <div
                    style={{
                      fontSize: 14,
                      fontWeight: 800,
                      color: "#f7efe0",
                      lineHeight: 1.25,
                      whiteSpace: "nowrap",
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                    }}
                  >
                    {card.name}
                  </div>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 5, alignItems: "center", fontSize: 11 }}>
                    <span style={{ color: "#6cc2ff", fontWeight: 700 }}>Cost {card.cost}</span>
                    {card.type === "genju" && (
                      <span style={{ color: "#9fe6b0", fontWeight: 700 }}>
                        {card.attack}/{card.health}
                      </span>
                    )}
                    <span style={{ color: "#8b97a6" }}>所持 {collection[card.id] ?? 0}</span>
                  </div>
                </div>
              </button>
              <div style={{ display: "grid", gap: 5, justifyItems: "end" }}>
                <button
                  type="button"
                  style={detailButtonStyle}
                  onClick={() => onPreview(card)}
                  title={`${card.name}の詳細を表示`}
                >
                  詳細
                </button>
                <span
                  aria-hidden="true"
                  style={{
                    color: canAdd ? "#52b8ff" : "#4b586a",
                    fontWeight: 900,
                    fontSize: 16,
                    lineHeight: 1,
                  }}
                >
                  ＋
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

function PreviewPane({ card, onOpenModal }: { card: CardDef | null; onOpenModal(): void }) {
  return (
    <section
      className="g-panel"
      style={{ minHeight: 0, display: "grid", gridTemplateRows: "auto 1fr", overflow: "hidden" }}
      aria-label="カードプレビュー"
    >
      <PanelHeader title="カードプレビュー" subtitle={card ? card.name : "未選択"} />
      <div style={{ minHeight: 0, overflowY: "auto", padding: 14, display: "grid", gap: 14, alignContent: "start" }}>
        {!card ? (
          <p style={{ margin: 0, color: "#8b97a6", fontSize: 14 }}>
            カードにカーソルを合わせるか「詳細」を押すとここに表示されます。
          </p>
        ) : (
          <>
            <button
              type="button"
              onClick={onOpenModal}
              title="クリックで拡大表示"
              style={{
                position: "relative",
                border: `2px solid ${RARITY_BORDER[card.rarity]}`,
                borderRadius: 11,
                background: "#090d14",
                padding: 0,
                cursor: "pointer",
                height: 220,
                display: "grid",
                placeItems: "center",
                overflow: "hidden",
              }}
            >
              {card.art ? (
                <>
                  <img
                    src={card.art}
                    alt=""
                    aria-hidden="true"
                    style={{
                      position: "absolute",
                      inset: 0,
                      width: "100%",
                      height: "100%",
                      objectFit: "cover",
                      filter: "blur(14px) brightness(0.55)",
                      transform: "scale(1.12)",
                    }}
                  />
                  <img
                    src={card.fullArt ?? card.art}
                    alt={card.name}
                    style={{
                      position: "relative",
                      zIndex: 1,
                      width: "100%",
                      height: "100%",
                      objectFit: "contain",
                      display: "block",
                    }}
                  />
                </>
              ) : (
                <span style={{ color: "#8b97a6", fontSize: 14, fontWeight: 800 }}>No Art</span>
              )}
              <span
                style={{
                  position: "absolute",
                  right: 8,
                  bottom: 8,
                  zIndex: 2,
                  padding: "3px 9px",
                  borderRadius: 999,
                  background: "rgba(10, 14, 22, 0.8)",
                  border: "1px solid rgba(232, 200, 112, 0.45)",
                  color: "#e8e0d0",
                  fontSize: 11,
                  fontWeight: 700,
                }}
              >
                拡大表示
              </span>
            </button>
            <CardPreviewBody card={card} compact />
          </>
        )}
      </div>
    </section>
  );
}

function PanelHeader({ title, subtitle }: { title: string; subtitle: string }) {
  return (
    <header
      style={{
        borderBottom: "1px solid rgba(58, 76, 104, 0.65)",
        padding: "10px 14px",
        display: "flex",
        alignItems: "baseline",
        justifyContent: "space-between",
        gap: 10,
      }}
    >
      <h2 style={{ margin: 0, fontSize: 16, lineHeight: 1.2, color: "#f7efe0" }}>{title}</h2>
      <span style={{ color: "#8b97a6", fontSize: 11, fontWeight: 700 }}>{subtitle}</span>
    </header>
  );
}

function CostBadge({ cost }: { cost: number }) {
  return (
    <span
      style={{
        width: 28,
        height: 28,
        borderRadius: 999,
        border: "1px solid rgba(228, 245, 255, 0.85)",
        background: "#2684d4",
        color: "#ffffff",
        display: "grid",
        placeItems: "center",
        fontFamily: 'Georgia, "Times New Roman", serif',
        fontSize: 14,
        fontWeight: 900,
        boxShadow: "0 2px 8px rgba(0,0,0,0.4)",
      }}
    >
      {cost}
    </span>
  );
}

function CardThumb({ card }: { card: CardDef }) {
  return (
    <div
      style={{
        width: 52,
        height: 64,
        border: "1px solid #354660",
        borderRadius: 6,
        background: "#141a24",
        overflow: "hidden",
        display: "grid",
        placeItems: "center",
      }}
    >
      {card.art ? (
        <img
          src={card.art}
          alt=""
          style={{ width: "100%", height: "100%", objectFit: "cover", objectPosition: "50% 30%", display: "block" }}
        />
      ) : (
        <span style={{ color: "#8b97a6", fontSize: 10, fontWeight: 800 }}>No Art</span>
      )}
    </div>
  );
}

function SmallButton({
  label,
  title,
  disabled = false,
  onClick,
}: {
  label: string;
  title: string;
  disabled?: boolean;
  onClick(): void;
}) {
  return (
    <button
      type="button"
      className="g-btn g-btn--icon"
      title={title}
      aria-label={title}
      disabled={disabled}
      onClick={onClick}
    >
      {label}
    </button>
  );
}

function canAddToDeck(deck: Deck, collection: Record<string, number>, cardId: string): boolean {
  const card = CARD_BY_ID[cardId];
  if (!card || deckCount(deck) >= DECK_SIZE) {
    return false;
  }

  const cardCount = countCard(deck, cardId);
  if (cardCount >= COPY_LIMIT[card.rarity] || cardCount >= (collection[cardId] ?? 0)) {
    return false;
  }

  const totalLimit = DECK_TOTAL_LIMIT[card.rarity];
  return totalLimit === undefined || countRarity(deck, card.rarity) < totalLimit;
}

function countCard(deck: Deck, cardId: string): number {
  return deck.cards.reduce((total, entry) => total + (entry.cardId === cardId ? entry.count : 0), 0);
}

function countRarity(deck: Deck, rarity: Rarity): number {
  return deck.cards.reduce((total, entry) => {
    const card = CARD_BY_ID[entry.cardId];
    return total + (card?.rarity === rarity ? entry.count : 0);
  }, 0);
}

function normalizeEntries(entries: DeckEntry[]): DeckEntry[] {
  return entries
    .filter((entry) => entry.count > 0)
    .map((entry) => ({ cardId: entry.cardId, count: entry.count }));
}
