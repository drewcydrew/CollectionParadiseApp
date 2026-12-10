import React from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Platform,
  TouchableOpacity,
  Linking,
  StatusBar,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import colours from "../styles/colours";

const SupportScreen = () => {
  const handleEmailPress = () => {
    Linking.openURL(
      "mailto:andrewjovaras@gmail.com?subject=Library%20Lookup%20Support",
    );
  };

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar
        barStyle="light-content"
        backgroundColor={colours.panelBackground}
      />
      <ScrollView style={styles.scrollContainer}>
        <View style={styles.content}>
          <Text style={styles.title}>Support Center</Text>

          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Contact Us</Text>
            <Text style={styles.description}>
              If you're experiencing any issues or have questions about the app,
              please reach out to our support team.
            </Text>

            <View style={styles.emailContainer}>
              <Text style={styles.label}>Email:</Text>
              <TouchableOpacity onPress={handleEmailPress}>
                <Text style={styles.emailLink}>
                  support@collectionparadise.com.au
                </Text>
              </TouchableOpacity>
            </View>

            <Text style={styles.responseTime}>
              We typically respond within 24-48 hours during business days.
            </Text>
          </View>

          <View style={styles.card}>
            <Text style={styles.sectionTitle}>FAQ</Text>
            <Text style={styles.questionText}>How do I reset my password?</Text>
            <Text style={styles.answerText}>
              You can reset your password by visiting the login page and
              clicking on "Forgot Password".
            </Text>

            <View style={styles.divider} />

            <Text style={styles.questionText}>Is my library data secure?</Text>
            <Text style={styles.answerText}>
              Yes, all your library data is securely stored and encrypted.
            </Text>
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colours.background,
  },
  scrollContainer: {
    flex: 1,
    padding: 12,
  },
  content: {
    backgroundColor: colours.panelBackground,
    padding: 16,
    borderRadius: 10,
    ...(Platform.OS === "web"
      ? { boxShadow: "0 1px 3px rgba(0, 0, 0, 0.16)" }
      : {
          shadowColor: "#000",
          shadowOffset: { width: 0, height: 1 },
          shadowOpacity: 0.2,
          shadowRadius: 2,
          elevation: 2,
        }),
    maxWidth: Platform.OS === "web" ? 800 : "100%",
    alignSelf: "center",
    width: "100%",
  },
  title: {
    fontSize: 28,
    fontWeight: "700",
    marginBottom: 24,
    color: colours.text,
    textAlign: "center",
  },
  card: {
    backgroundColor: colours.panelBackground,
    borderRadius: 8,
    padding: 20,
    marginBottom: 20,
    borderWidth: 1,
    borderColor: colours.border,
  },
  sectionTitle: {
    fontSize: 20,
    fontWeight: "600",
    marginBottom: 12,
    color: colours.text,
  },
  description: {
    fontSize: 16,
    lineHeight: 24,
    color: colours.text,
    marginBottom: 16,
  },
  emailContainer: {
    flexDirection: "row",
    alignItems: "flex-start",
    backgroundColor: colours.background,
    padding: 12,
    borderRadius: 6,
    marginVertical: 10,
    borderWidth: 1,
    borderColor: colours.border,
    flexWrap: "wrap",
  },
  label: {
    fontSize: 16,
    fontWeight: "500",
    color: colours.text,
    marginRight: 8,
    flexShrink: 0,
  },
  emailLink: {
    fontSize: 16,
    color: colours.border,
    textDecorationLine: "underline",
    flex: 1,
    flexWrap: "wrap",
  },
  responseTime: {
    fontSize: 14,
    fontStyle: "italic",
    color: colours.idleText,
    marginTop: 8,
  },
  questionText: {
    fontSize: 16,
    fontWeight: "600",
    color: colours.text,
    marginTop: 12,
    marginBottom: 6,
  },
  answerText: {
    fontSize: 15,
    color: colours.text,
    lineHeight: 22,
  },
  divider: {
    height: 1,
    backgroundColor: colours.border,
    marginVertical: 16,
  },
});

export default SupportScreen;
