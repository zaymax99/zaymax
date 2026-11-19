import { useEffect, useRef, useSyncExternalStore } from "react";
import {
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { ZAYMAX_DESIGN } from "@/constants/zaymax-design";
import {
  dismissWebAlert,
  enterWebAlertButton,
  getWebAlertServerSnapshot,
  getWebAlertSnapshot,
  initialWebAlertButton,
  pressWebAlertButton,
  subscribeWebAlerts,
  type WebAlertRequest,
} from "@/lib/app-alert";

export function WebAlertHost() {
  return Platform.OS === "web" ? <WebAlertQueue /> : null;
}

function WebAlertQueue() {
  const request = useSyncExternalStore(
    subscribeWebAlerts,
    getWebAlertSnapshot,
    getWebAlertServerSnapshot,
  );
  return request ? <WebAlertDialog key={request.id} request={request} /> : null;
}

function WebAlertDialog({ request }: { request: WebAlertRequest }) {
  const firstButton = initialWebAlertButton(request);
  const focusedButton = useRef(firstButton);
  const buttonRefs = useRef<(View | null)[]>([]);
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (
        event.key !== "Enter" ||
        event.isComposing ||
        event.altKey ||
        event.ctrlKey ||
        event.metaKey
      )
        return;
      // Prevent RN-Web's own keyboard press from also submitting this or the
      // next queued dialog. Escape is handled once by Modal's keyup listener.
      event.preventDefault();
      event.stopPropagation();
      enterWebAlertButton(request.id, focusedButton.current, event.repeat);
    };
    document.addEventListener("keydown", onKeyDown, true);
    return () => document.removeEventListener("keydown", onKeyDown, true);
  }, [request.id]);

  return (
    <Modal
      visible
      transparent
      animationType="none"
      accessibilityLabel={request.title}
      onRequestClose={() => dismissWebAlert(request.id)}
      onShow={() => buttonRefs.current[firstButton]?.focus()}
    >
      <View style={styles.overlay}>
        <Pressable
          testID="web-alert-backdrop"
          accessible={false}
          focusable={false}
          style={StyleSheet.absoluteFill}
          onPress={() => dismissWebAlert(request.id, "backdrop")}
        />
        <View testID="web-alert-dialog" style={styles.dialog}>
          <ScrollView
            style={styles.scroll}
            contentContainerStyle={styles.content}
            keyboardShouldPersistTaps="handled"
          >
            <Text accessibilityRole="header" style={styles.title}>
              {request.title}
            </Text>
            {request.message ? (
              <Text style={styles.message}>{request.message}</Text>
            ) : null}
            <View style={styles.buttons}>
              {request.buttons.map((button, index) => (
                <Pressable
                  key={index}
                  ref={(element) => {
                    buttonRefs.current[index] = element;
                  }}
                  testID={`web-alert-button-${index}`}
                  accessibilityRole="button"
                  accessibilityLabel={button.text ?? "OK"}
                  onFocus={() => {
                    focusedButton.current = index;
                  }}
                  onPress={(event) => {
                    const detail = (event.nativeEvent as { detail?: number })
                      .detail;
                    if (detail !== undefined && detail > 1) return;
                    pressWebAlertButton(request.id, index);
                  }}
                  style={(state) => [
                    styles.button,
                    button.style === "destructive" && styles.destructive,
                    (state.pressed ||
                      ("focused" in state && Boolean(state.focused))) &&
                      styles.buttonActive,
                  ]}
                >
                  <Text
                    style={[
                      styles.buttonText,
                      button.style === "destructive" && styles.destructiveText,
                    ]}
                  >
                    {button.text ?? "OK"}
                  </Text>
                </Pressable>
              ))}
            </View>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 20,
    backgroundColor: ZAYMAX_DESIGN.colors.overlay,
  },
  dialog: {
    width: "100%",
    maxWidth: 440,
    maxHeight: "90%",
    borderRadius: 24,
    borderWidth: 1,
    borderColor: ZAYMAX_DESIGN.colors.borderStrong,
    backgroundColor: "#18181A",
    overflow: "hidden",
  },
  scroll: { flexGrow: 0 },
  content: { padding: 22 },
  title: {
    color: ZAYMAX_DESIGN.colors.action,
    fontSize: 21,
    lineHeight: 28,
    fontWeight: "700",
  },
  message: { color: "#C4C4CB", fontSize: 15, lineHeight: 22, marginTop: 12 },
  buttons: { marginTop: 22, gap: 10 },
  button: {
    minHeight: 48,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: ZAYMAX_DESIGN.colors.borderStrong,
    backgroundColor: "#252528",
  },
  buttonActive: {
    borderColor: ZAYMAX_DESIGN.colors.action,
    backgroundColor: "#363639",
  },
  destructive: {
    backgroundColor: ZAYMAX_DESIGN.colors.dangerSoft,
    borderColor: "#6A363A",
  },
  buttonText: {
    color: ZAYMAX_DESIGN.colors.action,
    fontSize: 15,
    lineHeight: 21,
    fontWeight: "600",
    textAlign: "center",
  },
  destructiveText: { color: "#FF9298" },
});
