import React from 'react';
import type { RunResult } from '../types/game';
import { getCharacterById } from '../data/characters';
import { getStageById } from '../data/stages';
import { PASSIVES, WEAPONS } from '../data/weapons';
import { useI18n } from '../i18n/I18nContext';
import { soundEngine } from '../systems/soundEngine';

export interface ResultModalProps {
  result: RunResult;
  onPlayAgain: () => void;
  onOpenTalents: () => void;
  onReturnSetup: () => void;
}

function formatDuration(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export const ResultModal: React.FC<ResultModalProps> = ({
  result,
  onPlayAgain,
  onOpenTalents,
  onReturnSetup,
}) => {
  const { pick } = useI18n();
  const baseUrl = import.meta.env.BASE_URL;
  const char = getCharacterById(result.characterId);
  const stage = getStageById(result.stageId);

  const headline = result.isEndless
    ? pick({
        'zh-TW': '星界裂隙・挑戰結算',
        en: 'Endless Rift Summary',
        ja: '無限モード・戦果報告',
      })
    : result.victory
      ? pick({ 'zh-TW': '星界凱旋・關卡制霸！', en: 'Stage Cleared!', ja: 'ステージ制覇！' })
      : pick({ 'zh-TW': '撤退結算・捲土重來', en: 'Fallen in Battle', ja: '戦闘終了・撤退' });

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true">
      <div className="modal-panel">
        <div className="modal-body">
          <div className="result-hero">
            <div className="result-portrait">
              <img
                src={`${baseUrl}${char.sprites.portrait}`}
                alt={pick(char.name)}
              />
            </div>

            <div className="result-heading">
              {result.newRecord && (
                <span className="record-badge">
                  ✦ {pick({ 'zh-TW': 'NEW RECORD · 刷新紀錄！', en: 'NEW RECORD!', ja: 'NEW RECORD · 新記録！' })} ✦
                </span>
              )}
              <h2
                className={`result-title ${
                  result.victory || result.isEndless
                    ? 'result-title--victory'
                    : 'result-title--defeat'
                }`}
              >
                {headline}
              </h2>
              <div style={{ fontSize: '0.9rem', color: 'var(--parchment-muted)' }}>
                {pick(char.name)} · {pick(stage.name)}
              </div>
            </div>
          </div>

          <div className="result-metrics">
            <div className="result-metric">
              <div className="result-metric__label">
                {pick({ 'zh-TW': '存活時間', en: 'Time Survived', ja: '生存時間' })}
              </div>
              <div className="result-metric__val">{formatDuration(result.elapsedSec)}</div>
            </div>

            <div className="result-metric">
              <div className="result-metric__label">
                {pick({ 'zh-TW': '擊破魔物', en: 'Enemies Defeated', ja: '撃破数' })}
              </div>
              <div className="result-metric__val">{result.kills.toLocaleString()}</div>
            </div>

            <div className="result-metric">
              <div className="result-metric__label">
                {pick({ 'zh-TW': '達成等級', en: 'Level Reached', ja: '到達レベル' })}
              </div>
              <div className="result-metric__val">LV {result.level}</div>
            </div>
          </div>

          <div className="gold-breakdown">
            <div className="gold-breakdown__row">
              <span>
                🪙 {pick({ 'zh-TW': '戰場拾取金幣', en: 'Gold Collected', ja: '獲得ゴールド' })}
              </span>
              <span>+{result.goldCollected.toLocaleString()}</span>
            </div>

            {result.stageClearBonus > 0 && (
              <div className="gold-breakdown__row">
                <span>
                  🏆 {pick({ 'zh-TW': '關卡通關獎勵', en: 'Stage Clear Bonus', ja: 'ステージクリア報酬' })}
                </span>
                <span>+{result.stageClearBonus.toLocaleString()}</span>
              </div>
            )}

            {result.milestoneBonus > 0 && (
              <div className="gold-breakdown__row">
                <span>
                  ∞ {pick({ 'zh-TW': '無限生存里程碑獎勵', en: 'Endless Milestone Bonus', ja: '無限生存マイルストーン報酬' })}
                </span>
                <span>+{result.milestoneBonus.toLocaleString()}</span>
              </div>
            )}

            <div className="gold-breakdown__row gold-breakdown__row--total">
              <span>
                ✦ {pick({ 'zh-TW': '本次總計入帳金幣', en: 'Total Gold Earned', ja: '合計獲得ゴールド' })}
              </span>
              <span>+{result.totalGoldEarned.toLocaleString()} 🪙</span>
            </div>
          </div>

          <div className="build-overview">
            <span className="build-overview__label">
              {pick({ 'zh-TW': '最終構築一覽', en: 'Final Build', ja: '最終ビルド' })}
            </span>
            <div className="build-chips">
              {result.weapons.map((slot) => {
                const w = WEAPONS[slot.id];
                return (
                  <span key={`w-${slot.id}`} className="build-chip">
                    <span>{w?.icon ?? '✦'}</span>
                    <span>{w ? pick(w.name) : slot.id}</span>
                    <span className="build-chip__lv">Lv {slot.level}</span>
                  </span>
                );
              })}
              {result.passives.map((slot) => {
                const p = PASSIVES[slot.id];
                return (
                  <span key={`p-${slot.id}`} className="build-chip">
                    <span>{p?.icon ?? '✧'}</span>
                    <span>{p ? pick(p.name) : slot.id}</span>
                    <span className="build-chip__lv">Lv {slot.level}</span>
                  </span>
                );
              })}
            </div>
          </div>
        </div>

        <div className="modal-footer">
          <button
            type="button"
            className="btn-velvet"
            onClick={() => {
              soundEngine.playUiClick();
              onReturnSetup();
            }}
          >
            ← {pick({ 'zh-TW': '返回整備室', en: 'Return to Setup', ja: '出撃準備室へ' })}
          </button>

          <div className="save-btn-row">
            <button
              type="button"
              className="btn-velvet"
              onClick={() => {
                soundEngine.playUiClick();
                onOpenTalents();
              }}
            >
              ✧ {pick({ 'zh-TW': '天賦強化殿堂', en: 'Talent Shop', ja: '天賦強化' })}
            </button>

            <button
              type="button"
              className="btn-gold"
              onClick={() => {
                soundEngine.playUiClick();
                onPlayAgain();
              }}
            >
              ⚔ {pick({ 'zh-TW': '再戰一場', en: 'Play Again', ja: 'もう一度出撃' })}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
