// 塔罗搭子 · 牌阵方案：用位置图示和适用场景说明全部牌阵，并可直接带牌阵进入抽牌。
import React from "react";
import { ArrowRight, Sparkles } from "lucide-react";
import { spreadMeta, spreadPositions, tarotDeck } from "@/lib/tarot";
import "./tarot.css";

export default function TarotSpreadsPanel({ onStartSpread }) {
  return (
    <div className="tarot-app">
      <div className="tarot-inner">
        <header className="tarot-spreads-header">
          <div>
            <span className="tarot-kicker">SPREAD GUIDE · 牌阵方案</span>
            <h2>先选一个观察结构，再抽牌。</h2>
            <p>不同牌阵不是预测准确率的高低，而是给同一个问题不同的观察顺序。具体的小问题可以用「单张指引」；想理清脉络用「时间三张」或「马蹄七张」；比较方案用「二选一」；关系议题用「关系镜像」。</p>
          </div>
          <span className="tarot-spreads-count">{spreadMeta.length} 种牌阵 · {tarotDeck.length} 张牌</span>
        </header>
        <div className="tarot-spread-plans">
          {spreadMeta.map((spread, index) => {
            const positions = spreadPositions[spread.id] || [];
            return (
              <article key={spread.id} className="tarot-spread-plan">
                <div className="tarot-spread-plan-head">
                  <div className="tarot-spread-plan-title">
                    <span className="tarot-spread-plan-index">{String(index + 1).padStart(2, "0")}</span>
                    <div>
                      <h3>{spread.name}</h3>
                      <p>{spread.tagline}</p>
                    </div>
                  </div>
                  <span className="tarot-spread-plan-count">{spread.count} 张</span>
                </div>
                <p className="tarot-spread-plan-best"><Sparkles size={11} /> 适合：{spread.bestFor}</p>
                <div className="tarot-spread-plan-diagram" aria-hidden="true">
                  {Array.from({ length: spread.count }).map((_, slot) => (
                    <span key={slot}>{slot + 1}</span>
                  ))}
                </div>
                <ol className="tarot-spread-plan-positions">
                  {positions.map((position) => (
                    <li key={position.name}>
                      <strong>{position.name}</strong>
                      <span>{position.description}</span>
                    </li>
                  ))}
                </ol>
                {onStartSpread && (
                  <button
                    type="button"
                    className="tarot-primary-btn tarot-spread-plan-start"
                    onClick={() => onStartSpread(spread.id)}
                  >
                    用这个牌阵抽牌 <ArrowRight size={14} />
                  </button>
                )}
              </article>
            );
          })}
        </div>
      </div>
    </div>
  );
}
