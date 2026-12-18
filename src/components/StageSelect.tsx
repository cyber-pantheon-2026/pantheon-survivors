import React from 'react';
import type { RunMode, SaveData, StageDef, StageId } from '../types/game';
import { getCharacterById } from '../data/characters';
import { useI18n } from '../i18n/I18nContext';
import { CS, fmt, formatClock } from '../i18n/campaignStrings';
import {
  countClearedStages,
  getCampaignOrder,
  getStageProgress,
  getUnlockRequirement,
  isCampaignUnlocked,
  isEndlessUnlocked,
} from '../systems/saveManager';
import { soundEngine } from '../systems/soundEngine';

/** Per-stage card identity (art tile + emblem + hazard fallback text). */
const STAGE_VISUALS: Record<number, { tile: string; emblem: string; hazard: keyof typeof CS }> = {
  1: { tile: 'arena/stage_1_twilight_cathedral.webp', emblem: '✟', hazard: 'hazard1' },
  2: { tile: 'arena/stage_2_neon_arcade.webp', emblem: '◈', hazard: 'hazard2' },
  3: { tile: 'arena/stage_3_abyssal_trench.webp', emblem: '≋', hazard: 'hazard3' },
  4: { tile: 'arena/stage_4_lunar_ark.webp', emblem: '☾', hazard: 'hazard4' },
  5: { tile: 'arena/stage_5_pantheon_throne.webp', emblem: '♛', hazard: 'hazard5' },
  6: { tile: 'arena/stage_endless_astral_rift.webp', emblem: '✺', hazard: 'hazard6' },
};

export function unlockKey(mode: RunMode, stageId: string): string {
  return `${mode}:${stageId}`;
}

export interface StageSelectProps {
  save: SaveData;
  selectedStageId: StageId;
  selectedMode: RunMode;
  /** Unlock keys (see unlockKey) that should play the reveal animation once. */
  freshUnlocks: ReadonlySet<string>;
  onSelect: (stageId: StageId, mode: RunMode) => void;
}

export const StageSelect: React.FC<StageSelectProps> = ({
  save,
  selectedStageId,
  selectedMode,
  freshUnlocks,
  onSelect,
}) => {
  const { pick } = useI18n();
  const baseUrl = import.meta.env.BASE_URL;
  const order = getCampaignOrder();
  const cleared = countClearedStages(save);

  return (
    <div className="stage-select">
      <div className="stage-select__progress" aria-label={pick(CS.progressLabel)}>
        <span className="stage-select__progress-label">{pick(CS.progressLabel)}</span>
        <div className="stage-select__progress-track">
          {order.map((s) => (
            <span
              key={s.id}
              className={`stage-select__progress-node ${
                getStageProgress(save, s.id).cleared ? 'stage-select__progress-node--done' : ''
              } ${isCampaignUnlocked(save, s.id) ? '' : 'stage-select__progress-node--locked'}`}
            >
              {s.index}
            </span>
          ))}
        </div>
        <span className="stage-select__progress-count">
          {cleared} / {order.length}
        </span>
      </div>

      <div className="stage-grid">
        {order.map((stage) => (
          <StageTile
            key={stage.id}
            stage={stage}
            save={save}
            baseUrl={baseUrl}
            selected={stage.id === selectedStageId}
            selectedMode={selectedMode}
            freshUnlocks={freshUnlocks}
            onSelect={onSelect}
            pick={pick}
          />
        ))}
      </div>
    </div>
  );
};

interface StageTileProps {
  stage: StageDef;
  save: SaveData;
  baseUrl: string;
  selected: boolean;
  selectedMode: RunMode;
  freshUnlocks: ReadonlySet<string>;
  onSelect: (stageId: StageId, mode: RunMode) => void;
  pick: ReturnType<typeof useI18n>['pick'];
}

const StageTile: React.FC<StageTileProps> = ({
  stage,
  save,
  baseUrl,
  selected,
  selectedMode,
  freshUnlocks,
  onSelect,
  pick,
}) => {
  const progress = getStageProgress(save, stage.id);
  const campaignOpen = isCampaignUnlocked(save, stage.id);
  const endlessOpen = isEndlessUnlocked(save, stage.id);
  const req = getUnlockRequirement(stage.id);
  const visual = STAGE_VISUALS[stage.index] ?? STAGE_VISUALS[1];
  const freshCampaign = freshUnlocks.has(unlockKey('campaign', stage.id));
  const freshEndless = freshUnlocks.has(unlockKey('endless', stage.id));
  const stars =
    '★'.repeat(Math.min(6, stage.difficultyStars)) +
    '☆'.repeat(Math.max(0, 6 - stage.difficultyStars));
  const hazardName = stage.hazard?.name ? pick(stage.hazard.name) : pick(CS[visual.hazard]);
  const clearBonus = stage.campaign?.clearGoldBonus ?? stage.clearGoldBonus;
  const activeMode: RunMode = selected ? selectedMode : 'campaign';

  const style = {
    '--stage-a': stage.theme.bgPrimary,
    '--stage-b': stage.theme.bgSecondary,
    '--stage-glow': stage.theme.accentGlow,
    '--stage-tile': `url("${baseUrl}${visual.tile}")`,
  } as React.CSSProperties;

  const choose = (mode: RunMode) => {
    soundEngine.playUiClick();
    onSelect(stage.id, mode);
  };

  return (
    <div
      className={[
        'stage-tile',
        `stage-tile--s${stage.index}`,
        selected ? 'stage-tile--selected' : '',
        campaignOpen ? '' : 'stage-tile--locked',
        progress.cleared ? 'stage-tile--cleared' : '',
        freshCampaign ? 'stage-tile--reveal' : '',
      ].join(' ')}
      style={style}
    >
      <button
        type="button"
        className="stage-tile__hit"
        onClick={() => choose(campaignOpen ? activeMode : 'campaign')}
        aria-pressed={selected}
        aria-label={`${fmt(pick(CS.stageLabel), { n: stage.index })} ${pick(stage.name)}`}
      />
      <span className="stage-tile__art" aria-hidden="true" />
      <span className="stage-tile__shine" aria-hidden="true" />
      <span className="stage-tile__emblem" aria-hidden="true">
        {visual.emblem}
      </span>

      <div className="stage-tile__head">
        <span className="stage-tile__num">{fmt(pick(CS.stageLabel), { n: stage.index })}</span>
        <span className="stage-tile__stars" aria-label={`Difficulty ${stage.difficultyStars}`}>
          {stars}
        </span>
      </div>
      <div className="stage-tile__name">{pick(stage.name)}</div>
      <div className="stage-tile__subtitle">{pick(stage.subtitle)}</div>

      {campaignOpen ? (
        <>
          <div className="stage-tile__chips">
            <span className="stage-tile__chip">⚠ {hazardName}</span>
            <span className="stage-tile__chip">
              🪙 +{clearBonus.toLocaleString()} {pick(CS.clearBonus)}
            </span>
          </div>

          <div className="stage-tile__modes" role="radiogroup">
            <button
              type="button"
              role="radio"
              aria-checked={selected && selectedMode === 'campaign'}
              className={`stage-mode ${selected && selectedMode === 'campaign' ? 'stage-mode--on' : ''}`}
              onClick={() => choose('campaign')}
            >
              <span className="stage-mode__title">⚔ {pick(CS.modeCampaign)}</span>
              <span className="stage-mode__stat">
                {pick(CS.bestClear)}{' '}
                <strong>
                  {progress.bestClearTimeSec > 0 ? formatClock(progress.bestClearTimeSec) : '--:--'}
                </strong>
              </span>
            </button>
            <button
              type="button"
              role="radio"
              aria-checked={selected && selectedMode === 'endless'}
              disabled={!endlessOpen}
              className={[
                'stage-mode',
                'stage-mode--endless',
                selected && selectedMode === 'endless' ? 'stage-mode--on' : '',
                endlessOpen ? '' : 'stage-mode--locked',
                freshEndless ? 'stage-mode--reveal' : '',
              ].join(' ')}
              onClick={() => endlessOpen && choose('endless')}
              title={endlessOpen ? pick(CS.modeEndlessDesc) : pick(CS.lockReasonEndless)}
            >
              <span className="stage-mode__title">
                {endlessOpen ? '∞' : '🔒'} {pick(CS.modeEndless)}
                {freshEndless && <span className="stage-tile__new">{pick(CS.newBadge)}</span>}
              </span>
              <span className="stage-mode__stat">
                {endlessOpen ? (
                  <>
                    {pick(CS.bestEndless)}{' '}
                    <strong>
                      {progress.endlessBestSec > 0 ? formatClock(progress.endlessBestSec) : '--:--'}
                    </strong>
                  </>
                ) : (
                  pick(CS.lockReasonEndless)
                )}
              </span>
            </button>
          </div>
        </>
      ) : (
        <div className="stage-tile__lockinfo">
          <span className="stage-tile__padlock" aria-hidden="true">
            <span className="stage-tile__padlock-shackle" />
            <span className="stage-tile__padlock-body" />
          </span>
          <span className="stage-tile__lockreason">
            {req ? fmt(pick(CS.lockReasonCampaign), { stage: pick(req.name) }) : pick(CS.locked)}
          </span>
        </div>
      )}

      {progress.cleared && (
        <span className="stage-tile__seal" aria-label={pick(CS.cleared)}>
          <span>{pick(CS.cleared)}</span>
        </span>
      )}
      {freshCampaign && <span className="stage-tile__ribbon">{pick(CS.newBadge)}</span>}
      {freshCampaign && <span className="stage-tile__shatter" aria-hidden="true" />}

      {progress.cleared && (save.stageRecords[stage.id]?.clearedWith.length ?? 0) > 0 && (
        <span className="stage-tile__cleared-with">
          {save.stageRecords[stage.id].clearedWith.slice(0, 4).map((cid) => {
            const c = getCharacterById(cid);
            return (
              <img key={cid} src={`${baseUrl}${c.sprites.chibi}`} alt={pick(c.name)} title={pick(c.name)} />
            );
          })}
        </span>
      )}
    </div>
  );
};
