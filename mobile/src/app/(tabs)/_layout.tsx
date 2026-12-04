import { useEffect, useState } from "react";
import { Keyboard, Pressable, StyleSheet, Text, View } from "react-native";
import { Tabs } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ChatCircleText, ClockCounterClockwise, CoatHanger, ImagesSquare, UserCircle } from "phosphor-react-native";
import { BoutonLayer } from "../../components/bouton-roamer";
import { color, font, TAB_BAR_HEIGHT } from "../../theme";

const TABS = [
  { name: "index", label: "Stylist", Icon: ChatCircleText },
  { name: "history", label: "History", Icon: ClockCounterClockwise },
  { name: "wardrobe", label: "Wardrobe", Icon: CoatHanger },
  { name: "inspo", label: "Inspo", Icon: ImagesSquare },
  { name: "profile", label: "Profile", Icon: UserCircle },
] as const;

export default function TabsLayout() {
  const insets = useSafeAreaInsets();
  // The tab bar steps out of the way while typing, so the screen's own input can sit right on the keyboard.
  const [keyboard, setKeyboard] = useState(0);
  useEffect(() => {
    const show = Keyboard.addListener("keyboardDidShow", (e) => setKeyboard(e.endCoordinates.height));
    const hide = Keyboard.addListener("keyboardDidHide", () => setKeyboard(0));
    return () => { show.remove(); hide.remove(); };
  }, []);
  const typing = keyboard > 0;

  return (
    // One bouton above every tab, kept clear of the tab bar (or the keyboard).
    <BoutonLayer bottom={typing ? keyboard : TAB_BAR_HEIGHT + insets.bottom}>
      <Tabs
        screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: color.bg } }}
        tabBar={({ state, navigateToTab }) => typing ? null : <TabBar index={state.index} go={(i) => navigateToTab(state.routes[i].key)} />}
      >
        {TABS.map((t) => <Tabs.Screen key={t.name} name={t.name} />)}
      </Tabs>
    </BoutonLayer>
  );
}

function TabBar({ index, go }: { index: number; go: (i: number) => void }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[st.bar, { paddingBottom: insets.bottom, height: TAB_BAR_HEIGHT + insets.bottom }]}>
      {TABS.map((t, i) => {
        const on = i === index;
        return (
          <Pressable key={t.name} onPress={() => go(i)} style={st.tab} accessibilityRole="tab" accessibilityState={{ selected: on }}>
            <t.Icon size={24} weight={on ? "fill" : "regular"} color={on ? color.accent : color.muted} />
            <Text style={[st.label, on && { color: color.accent }]}>{t.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const st = StyleSheet.create({
  bar: { flexDirection: "row", backgroundColor: color.bgDeep, borderTopWidth: 1, borderTopColor: color.line },
  tab: { flex: 1, alignItems: "center", justifyContent: "center", gap: 3 },
  label: { color: color.muted, fontFamily: font.medium, fontSize: 11.5 },
});
