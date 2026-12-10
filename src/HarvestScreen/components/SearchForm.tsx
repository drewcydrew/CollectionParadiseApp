import React from "react";
import { useCallback } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ActivityIndicator,
  StyleSheet,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "../../context/ThemeContext";
import { lightColours } from "../../styles/colours";

interface SearchFormProps {
  searchQuery: { author: string; title: string; subject: string };
  setSearchQuery: (q: {
    author: string;
    title: string;
    subject: string;
  }) => void;
  handleSearch: () => void;
  isSearching: boolean;
  LibrarySelector: React.ReactNode;
}

const SearchForm: React.FC<SearchFormProps> = ({
  searchQuery,
  setSearchQuery,
  handleSearch,
  isSearching,
  LibrarySelector,
}) => {
  const { colours } = useTheme();
  const themedStyles = styles(colours);

  const runSearch = useCallback(() => {
    if (!isSearching) {
      handleSearch();
    }
  }, [handleSearch, isSearching]);

  return (
    <View style={themedStyles.searchSection}>
      <Text style={themedStyles.sectionTitle}>Search for books</Text>

      <View style={themedStyles.librarySelector}>{LibrarySelector}</View>

      <View style={themedStyles.inputContainer}>
        <Text style={themedStyles.inputLabel}>Author</Text>
        <TextInput
          style={themedStyles.input}
          value={searchQuery.author}
          onChangeText={(text) =>
            setSearchQuery({ ...searchQuery, author: text })
          }
          returnKeyType="search"
          onSubmitEditing={runSearch}
          blurOnSubmit={true}
          placeholder="Enter author name"
          placeholderTextColor={colours.text}
        />
      </View>
      <View style={themedStyles.inputContainer}>
        <Text style={themedStyles.inputLabel}>Title</Text>
        <TextInput
          style={themedStyles.input}
          value={searchQuery.title}
          onChangeText={(text) =>
            setSearchQuery({ ...searchQuery, title: text })
          }
          returnKeyType="search"
          onSubmitEditing={runSearch}
          blurOnSubmit={true}
          placeholder="Enter book title"
          placeholderTextColor={colours.text}
        />
      </View>
      <View style={themedStyles.inputContainer}>
        <Text style={themedStyles.inputLabel}>Subject</Text>
        <TextInput
          style={themedStyles.input}
          value={searchQuery.subject}
          onChangeText={(text) =>
            setSearchQuery({ ...searchQuery, subject: text })
          }
          returnKeyType="search"
          onSubmitEditing={runSearch}
          blurOnSubmit={true}
          placeholder="Enter subject or topic"
          placeholderTextColor={colours.text}
        />
      </View>
      <TouchableOpacity
        style={themedStyles.searchButton}
        onPress={runSearch}
        disabled={isSearching}
      >
        {isSearching ? (
          <ActivityIndicator size="small" color={colours.text} />
        ) : (
          <>
            <Ionicons name="search" size={16} color={colours.text} />
            <Text style={themedStyles.searchButtonText}>Search</Text>
          </>
        )}
      </TouchableOpacity>
    </View>
  );
};

const styles = (colours: typeof lightColours) =>
  StyleSheet.create({
    searchSection: {
      marginBottom: 20,
    },
    sectionTitle: {
      fontSize: 16,
      fontWeight: "bold",
      color: colours.text,
      marginBottom: 10,
    },
    inputContainer: {
      marginBottom: 15,
    },
    inputLabel: {
      fontSize: 16,
      marginBottom: 5,
      color: colours.text,
    },
    input: {
      borderWidth: 1,
      borderColor: colours.border,
      borderRadius: 5,
      padding: 10,
      fontSize: 16,
      color: colours.text,
      backgroundColor: colours.background,
    },
    searchButton: {
      backgroundColor: colours.panelBackground,
      borderColor: colours.border,
      borderWidth: 1,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      padding: 10,
      borderRadius: 5,
      marginTop: 5,
    },
    searchButtonText: {
      color: colours.text,
      marginLeft: 8,
      fontWeight: "500",
    },
    librarySelector: {
      marginBottom: 15,
    },
  });

export default SearchForm;
