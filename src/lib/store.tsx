import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { allReleaseTimes, DataInfo, fetchRealIndicators, Indicator, loadIndicators } from './indicators';
import { nowJst } from './theme';
import type { Trade } from './trades';

export type Settings = {
  /** MTサーバー時間を日本時間にするための時差（時間）。多くの業者は冬+7・夏+6 */
  offsetHours: number;
  /** 1日の損失上限（円）。0で無効 */
  dailyLossLimit: number;
  /** 1ロットの通貨数 */
  lotUnit: number;
  /** 発表前に通知する指標のID */
  notify: string[];
};

const DEFAULTS: Settings = { offsetHours: 7, dailyLossLimit: 0, lotUnit: 100000, notify: ['nfp', 'cpi', 'fomc', 'boj'] };

type Ctx = {
  ready: boolean;
  trades: Trade[];
  setTrades: (t: Trade[]) => void;
  settings: Settings;
  setSettings: (s: Partial<Settings>) => void;
  indicators: Indicator[];
  releaseTimes: number[];
  dataInfo: DataInfo;
};

const C = createContext<Ctx | null>(null);
const K_TRADES = 'scalpnote.trades.v1';
const K_SETTINGS = 'scalpnote.settings.v1';

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  const [trades, setTradesState] = useState<Trade[]>([]);
  const [settings, setSettingsState] = useState<Settings>(DEFAULTS);
  const [indicators, setIndicators] = useState<Indicator[]>(() => loadIndicators(nowJst()));
  const [dataInfo, setDataInfo] = useState<DataInfo>({ sample: true, updated: null });
  const releaseTimes = useMemo(() => allReleaseTimes(indicators).map((x) => x.t), [indicators]);

  useEffect(() => {
    fetchRealIndicators().then((r) => {
      if (r) {
        setIndicators(r.indicators);
        setDataInfo({ sample: false, updated: r.updated });
      }
    });
  }, []);

  useEffect(() => {
    (async () => {
      try {
        const [t, s] = await Promise.all([AsyncStorage.getItem(K_TRADES), AsyncStorage.getItem(K_SETTINGS)]);
        if (t) setTradesState(JSON.parse(t));
        if (s) setSettingsState({ ...DEFAULTS, ...JSON.parse(s) });
      } catch {
        // 保存領域が使えない環境でも動くようにする
      }
      setReady(true);
    })();
  }, []);

  const setTrades = (t: Trade[]) => {
    setTradesState(t);
    AsyncStorage.setItem(K_TRADES, JSON.stringify(t)).catch(() => {});
  };
  const setSettings = (p: Partial<Settings>) => {
    setSettingsState((prev) => {
      const next = { ...prev, ...p };
      AsyncStorage.setItem(K_SETTINGS, JSON.stringify(next)).catch(() => {});
      return next;
    });
  };

  return (
    <C.Provider value={{ ready, trades, setTrades, settings, setSettings, indicators, releaseTimes, dataInfo }}>
      {children}
    </C.Provider>
  );
}

export const useStore = () => {
  const v = useContext(C);
  if (!v) throw new Error('StoreProvider missing');
  return v;
};
