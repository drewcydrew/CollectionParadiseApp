import React from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
} from "react-native";
import { useTheme } from "../context/ThemeContext";
import { Ionicons } from "@expo/vector-icons";
import colours from "../styles/colours";

interface PrivacyPolicyPanelProps {
  appName: string;
  onAccept: () => void;
}

const PrivacyPolicyPanel = ({ appName, onAccept }: PrivacyPolicyPanelProps) => {
  return (
    <View style={styles.privacyContainer}>
      <View style={styles.modalHeader}>
        <Text style={styles.modalTitle}>Privacy Policy</Text>
      </View>

      <ScrollView
        style={styles.scrollContent}
        contentContainerStyle={styles.contentContainer}
      >
        <Text style={styles.lastUpdated}>Effective Date: April 17, 2025</Text>

        <Text style={styles.introduction}>
          Thank you for using {appName}. Your privacy is important to us. This
          Privacy Policy outlines how your data is handled when you use our app.
        </Text>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>1. Data Usage and Storage</Text>
          <Text style={styles.paragraph}>
            Our application connects to a test development database that
            contains dummy library data. This data is used solely for
            demonstration and testing purposes and does not represent real
            users, books, or any personal information.
          </Text>
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>2. Saved Lists</Text>
          <Text style={styles.paragraph}>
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
          <Text style={styles.paragraph}>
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
          <Text style={styles.paragraph}>
            We do not collect, store, or share any personal data or identifiable
            information. The app operates without requiring a login, and no
            user-identifying information is transmitted.
          </Text>
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>4. Third-Party Access</Text>
          <Text style={styles.paragraph}>
            There is no integration with third-party services. However, as saved
            lists are stored in a shared cloud database, they may be visible to
            other app users.
          </Text>
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>5. Changes to This Policy</Text>
          <Text style={styles.paragraph}>
            If we make any changes to this Privacy Policy, we will update the
            effective date at the top. We encourage you to review this policy
            periodically.
          </Text>
        </View>

        <View style={styles.actionButtonsContainer}>
          <TouchableOpacity style={styles.acceptButton} onPress={onAccept}>
            <Text style={styles.acceptButtonText}>I Accept</Text>
            <Ionicons
              name="checkmark"
              size={20}
              color="#FFFFFF"
              style={{ marginLeft: 8 }}
            />
          </TouchableOpacity>
        </View>
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  privacyContainer: {
    width: "90%",
    height: "80%",
    maxWidth: 600,
    backgroundColor: colours.panelBackground,
    borderColor: colours.border,
    borderWidth: 1,
    borderRadius: 12,
    overflow: "hidden",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 3,
    elevation: 4,
  },
  modalHeader: {
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: colours.border,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: "bold",
    color: colours.text,
  },
  scrollContent: {
    flex: 1,
  },
  contentContainer: {
    padding: 16,
    paddingBottom: 40,
  },
  lastUpdated: {
    fontSize: 14,
    color: colours.text,
    marginBottom: 24,
    fontStyle: "italic",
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
    fontSize: 16,
    fontWeight: "bold",
    color: colours.text,
    marginBottom: 8,
  },
  paragraph: {
    fontSize: 14,
    color: colours.text,
    marginBottom: 12,
    lineHeight: 20,
  },
  bulletPoints: {
    marginLeft: 8,
    marginBottom: 12,
  },
  bulletPoint: {
    fontSize: 14,
    lineHeight: 20,
    color: colours.text,
    marginBottom: 4,
  },
  actionButtonsContainer: {
    marginTop: 20,
    marginBottom: 10,
    alignItems: "center",
  },
  acceptButton: {
    backgroundColor: colours.text,
    paddingVertical: 12,
    paddingHorizontal: 24,
    borderRadius: 25,
    minWidth: 200,
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "center",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 3,
    elevation: 4,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.1)",
  },
  acceptButtonText: {
    color: "#FFFFFF",
    fontSize: 16,
    fontWeight: "600",
  },
});

export default PrivacyPolicyPanel;
