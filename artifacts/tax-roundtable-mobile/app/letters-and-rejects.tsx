import React from "react";
import { Redirect } from "expo-router";

export default function LettersAndRejectsDeepLink() {
  return <Redirect href="/(tabs)/rejects" />;
}
