/**
 * Learn more about deep linking with React Navigation
 * https://reactnavigation.org/docs/deep-linking
 * https://reactnavigation.org/docs/configuring-links
 */

import { LinkingOptions } from "@react-navigation/native";
import * as Linking from "expo-linking";

import { RootStackParamList } from "../types";
import { isImportUri } from "../services/importService";

const linking: LinkingOptions<RootStackParamList> = {
  prefixes: [
    Linking.createURL("/"),
    "interval://", // support native custom scheme
  ],
  async getInitialURL() {
    const url = await Linking.getInitialURL();
    if (!url || isImportUri(url)) {
      return null;
    }
    return url;
  },
  subscribe(listener) {
    const subscription = Linking.addEventListener("url", ({ url }) => {
      if (url && !isImportUri(url)) {
        listener(url);
      }
    });
    return () => {
      subscription?.remove();
    };
  },
  config: {
    screens: {
      Root: "selecttimer",
      Timer: "timer",
      GenerateTimer: "generatetimer",
      Completion: "completion",
      Modal: "modal",
      NotFound: "*",
    },
  },
};

export default linking;
