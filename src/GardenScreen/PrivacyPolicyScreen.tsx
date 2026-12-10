import React from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Platform,
  StatusBar,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import colours from "../styles/colours";

const PrivacyPolicyScreen = () => {
  return (
    <SafeAreaView style={styles.container}>
      <StatusBar
        barStyle="light-content"
        backgroundColor={colours.panelBackground}
      />
      <ScrollView style={styles.contentContainer}>
        <View style={styles.content}>
          <Text style={styles.title}>Privacy Policy</Text>
          <Text style={styles.date}>Effective Date: April 17, 2025</Text>

          <Text style={styles.introduction}>
            Thank you for using our application. Your privacy is important to
            us. This Privacy Policy outlines how your data is handled when you
            use our app.
          </Text>

          <View style={styles.section}>
            <Text style={styles.sectionTitle}>1. Data Usage and Storage</Text>
            <Text style={styles.sectionText}>
              Our application connects to a test development database that
              contains dummy library data. This data is used solely for
              demonstration and testing purposes and does not represent real
              users, books, or any personal information.
            </Text>
          </View>

          <View style={styles.section}>
            <Text style={styles.sectionTitle}>2. Saved Lists</Text>
            <Text style={styles.sectionText}>
              Users have the ability to save lists that include:
            </Text>
            <View style={styles.bulletPoints}>
              <Text style={styles.bulletPoint}>
                • Selected book titles (from the dummy dataset)
              </Text>
              <Text style={styles.bulletPoint}>
                • Text-based search parameters
              </Text>
            </View>
            <Text style={styles.sectionText}>
              These saved lists are now stored online and are accessible to all
              users of the application. Lists are associated with anonymous
              session IDs and are not linked to any personal accounts. Please be
              aware that saved lists may be viewed or modified by other users.
            </Text>
          </View>

          <View style={styles.section}>
            <Text style={styles.sectionTitle}>
              3. No Personal Data Collection
            </Text>
            <Text style={styles.sectionText}>
              We do not collect, store, or share any personal data or
              identifiable information. The app operates without requiring a
              login, and no user-identifying information is transmitted.
            </Text>
          </View>

          <View style={styles.section}>
            <Text style={styles.sectionTitle}>4. Third-Party Access</Text>
            <Text style={styles.sectionText}>
              There is no integration with third-party services. However, as
              saved lists are stored in a shared cloud database, they may be
              visible to other app users.
            </Text>
          </View>

          <View style={styles.section}>
            <Text style={styles.sectionTitle}>5. Changes to This Policy</Text>
            <Text style={styles.sectionText}>
              If we make any changes to this Privacy Policy, we will update the
              effective date at the top. We encourage you to review this policy
              periodically.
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
  contentContainer: {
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
    marginBottom: 8,
    color: colours.text,
  },
  date: {
    fontSize: 14,
    color: colours.idleText,
    marginBottom: 24,
  },
  introduction: {
    fontSize: 16,
    lineHeight: 24,
    color: colours.text,
    marginBottom: 24,
  },
  section: {
    marginBottom: 24,
  },
  sectionTitle: {
    fontSize: 20,
    fontWeight: "600",
    color: colours.text,
    marginBottom: 12,
  },
  sectionText: {
    fontSize: 16,
    lineHeight: 24,
    color: colours.text,
    marginBottom: 12,
  },
  bulletPoints: {
    marginLeft: 8,
    marginBottom: 12,
  },
  bulletPoint: {
    fontSize: 16,
    lineHeight: 24,
    color: colours.text,
    marginBottom: 4,
  },
});

export default PrivacyPolicyScreen;
