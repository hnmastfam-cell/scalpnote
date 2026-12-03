import { StatusBar } from 'expo-status-bar';
import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { MindProvider } from './lib/mind';
import { StoreProvider } from './lib/store';
import { C } from './lib/theme';
import AnalysisScreen from './screens/AnalysisScreen';
import CalcScreen from './screens/CalcScreen';
import IndicatorsScreen from './screens/IndicatorsScreen';
import JournalScreen from './screens/JournalScreen';
import MindScreen from './screens/MindScreen';

type Tab = 'ind' | 'journal' | 'analysis' | 'mind' | 'calc';
const TABS: { key: Tab; icon: string; label: string; title: string }[] = [
  { key: 'ind', icon: '📅', label: '指標', title: '経済指標とドル円の値動き' },
  { key: 'journal', icon: '📒', label: '記録', title: 'トレード記録' },
  { key: 'analysis', icon: '📊', label: '分析', title: 'スキャルピング分析' },
  { key: 'mind', icon: '🧘', label: 'メンタル', title: 'マインドセット' },
  { key: 'calc', icon: '🧮', label: '計算', title: 'ロット計算・損失上限' },
];

export default function App() {
  const [tab, setTab] = useState<Tab>('ind');
  const cur = TABS.find((t) => t.key === tab)!;
  return (
    <SafeAreaProvider>
      <StoreProvider>
        <MindProvider>
          <SafeAreaView style={st.root} edges={['top', 'bottom']}>
            <StatusBar style="light" />
            <View style={st.header}>
              <Text style={st.brand}>スキャルノート</Text>
              <View style={st.titleRow}>
                <Text style={st.title}>{cur.title}</Text>
              </View>
            </View>
            <View style={{ flex: 1 }}>
              {tab === 'ind' && <IndicatorsScreen />}
              {tab === 'journal' && <JournalScreen />}
              {tab === 'analysis' && <AnalysisScreen />}
              {tab === 'mind' && <MindScreen />}
              {tab === 'calc' && <CalcScreen />}
            </View>
            <View style={st.tabbar}>
              {TABS.map((t) => (
                <Pressable key={t.key} style={st.tab} onPress={() => setTab(t.key)}>
                  <Text style={[st.icon, tab !== t.key && { opacity: 0.45 }]}>{t.icon}</Text>
                  <Text style={[st.tabLabel, tab === t.key && { color: C.accent }]}>{t.label}</Text>
                </Pressable>
              ))}
            </View>
          </SafeAreaView>
        </MindProvider>
      </StoreProvider>
    </SafeAreaProvider>
  );
}

const st = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.bg },
  header: { paddingHorizontal: 16, paddingTop: 10, paddingBottom: 8, borderBottomWidth: 1, borderBottomColor: C.line },
  brand: { color: C.accent, fontSize: 12, fontWeight: '800', letterSpacing: 1 },
  titleRow: { flexDirection: 'row', alignItems: 'center', marginTop: 2 },
  title: { color: C.text, fontSize: 19, fontWeight: '800' },
  pro: { backgroundColor: C.pro, borderRadius: 4, paddingHorizontal: 6, paddingVertical: 2, marginLeft: 8 },
  proText: { color: '#1B1030', fontSize: 10, fontWeight: '800' },
  tabbar: { flexDirection: 'row', borderTopWidth: 1, borderTopColor: C.line, backgroundColor: C.card, paddingTop: 6, paddingBottom: 4 },
  tab: { flex: 1, alignItems: 'center', paddingVertical: 4 },
  icon: { fontSize: 20 },
  tabLabel: { color: C.sub, fontSize: 10, marginTop: 2, fontWeight: '600' },
});
