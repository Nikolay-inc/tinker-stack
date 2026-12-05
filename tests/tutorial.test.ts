import { beforeEach, describe, expect, it } from 'vitest';
import { emptySave, memoryBackend, migrate, SaveService } from '../src/save/SaveService';
import { mergeSaves, toCloudPayload } from '../src/cloud/merge';
import { markTip, tipSeen } from '../src/tutorial';

describe('подсказки обучения: каждая один раз', () => {
  beforeEach(() => SaveService.setBackend(memoryBackend()));

  it('до показа — не видели, после markTip — видели, повтор не дублирует', () => {
    expect(tipSeen('tabs')).toBe(false);
    markTip('tabs');
    markTip('tabs');
    expect(tipSeen('tabs')).toBe(true);
    expect(tipSeen('drag')).toBe(false);
    expect(SaveService.load().profile.tipsSeen).toEqual(['tabs']);
  });

  it('старое сохранение — пусто; мусор отбрасывается; при входе — объединение с облаком', () => {
    expect(migrate({ version: 1, profile: {} }).profile.tipsSeen).toEqual([]);
    expect(migrate({ version: 2, profile: { tipsSeen: ['tabs', 3, 'tabs', 'drag'] } }).profile.tipsSeen).toEqual(['tabs', 'drag']);
    const local = emptySave();
    local.profile.tipsSeen = ['tabs'];
    const cloud = emptySave();
    cloud.profile.tipsSeen = ['drag'];
    expect(mergeSaves(local, toCloudPayload(cloud)).profile.tipsSeen.sort()).toEqual(['drag', 'tabs']);
  });
});
