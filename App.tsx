import React, { useState, useCallback } from 'react';
import { StatusBar } from 'expo-status-bar';
import { ActivityIndicator, View, StyleSheet, TouchableOpacity } from 'react-native';
import { NavigationContainer } from '@react-navigation/native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import {
  useFonts,
  DMSans_400Regular,
  DMSans_500Medium,
} from '@expo-google-fonts/dm-sans';
import {
  Poppins_600SemiBold,
  Poppins_700Bold,
} from '@expo-google-fonts/poppins';
import { AppProvider, useApp } from './src/context/AppContext';
import LoginScreen from './src/screens/LoginScreen';
import DashboardScreen from './src/screens/DashboardScreen';
import HarvestScreen from './src/screens/HarvestScreen';
import PickupScreen from './src/screens/PickupScreen';
import MoistureScreen from './src/screens/MoistureScreen';
import DryingScreen from './src/screens/DryingScreen';
import BookingsScreen from './src/screens/BookingsScreen';
import OutturnScreen from './src/screens/OutturnScreen';
import PaymentsScreen from './src/screens/PaymentsScreen';
import ReportsScreen from './src/screens/ReportsScreen';
import SeasonScreen from './src/screens/SeasonScreen';
import SettingsScreen from './src/screens/SettingsScreen';
import BiometricLockScreen from './src/screens/BiometricLockScreen';
import DrawerMenu from './src/components/DrawerContent';
import UpdatePrompt from './src/components/UpdatePrompt';
import ChangelogModal from './src/components/ChangelogModal';
import TutorialModal from './src/components/TutorialModal';
import { colors, fontFamily, fontSize, spacing } from './src/theme';

const Tab = createBottomTabNavigator();

const TAB_ICONS: Record<string, { outline: keyof typeof Ionicons.glyphMap; filled: keyof typeof Ionicons.glyphMap }> = {
  Dashboard: { outline: 'home-outline', filled: 'home' },
  Harvest: { outline: 'leaf-outline', filled: 'leaf' },
  Pickup: { outline: 'car-outline', filled: 'car' },
  Moisture: { outline: 'water-outline', filled: 'water' },
  Drying: { outline: 'sunny-outline', filled: 'sunny' },
  Bookings: { outline: 'bookmark-outline', filled: 'bookmark' },
  Outturn: { outline: 'cube-outline', filled: 'cube' },
  Payments: { outline: 'cash-outline', filled: 'cash' },
  Reports: { outline: 'bar-chart-outline', filled: 'bar-chart' },
  Season: { outline: 'calendar-outline', filled: 'calendar' },
  Settings: { outline: 'cog-outline', filled: 'cog' },
};

function AppContent() {
  const { isReady, isLoggedIn, biometricLocked } = useApp();
  const insets = useSafeAreaInsets();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [changelogOpen, setChangelogOpen] = useState(false);
  const [tutorialOpen, setTutorialOpen] = useState(false);
  const navigationRef = React.useRef<any>(null);

  const openDrawer = useCallback(() => setDrawerOpen(true), []);
  const closeDrawer = useCallback(() => setDrawerOpen(false), []);

  const handleNavigate = useCallback((tab: string) => {
    navigationRef.current?.navigate(tab);
  }, []);

  if (!isReady) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator size="large" color={colors.text} />
      </View>
    );
  }

  if (!isLoggedIn) {
    return (
      <>
        <LoginScreen />
        <StatusBar style="dark" />
      </>
    );
  }

  if (biometricLocked) {
    return (
      <>
        <BiometricLockScreen />
        <StatusBar style="dark" />
      </>
    );
  }

  return (
    <NavigationContainer ref={navigationRef}>
      <Tab.Navigator
        screenOptions={({ route }) => ({
          headerStyle: {
            backgroundColor: colors.surface,
            elevation: 0,
            shadowOpacity: 0,
            borderBottomWidth: StyleSheet.hairlineWidth,
            borderBottomColor: colors.border,
          },
          headerTintColor: colors.text,
          headerTitleStyle: {
            fontFamily: fontFamily.semiBold,
            fontSize: fontSize.lg,
          },
          headerLeft: () => (
            <TouchableOpacity
              onPress={openDrawer}
              style={{ marginLeft: spacing.lg }}
              activeOpacity={0.7}
            >
              <Ionicons name="menu-outline" size={24} color={colors.text} />
            </TouchableOpacity>
          ),
          tabBarActiveTintColor: colors.text,
          tabBarInactiveTintColor: colors.textMuted,
          tabBarShowLabel: false,
          tabBarStyle: {
            backgroundColor: colors.surface,
            borderTopColor: colors.border,
            height: 52 + insets.bottom,
            paddingBottom: insets.bottom,
          },
          tabBarIcon: ({ focused, size }) => {
            const icons = TAB_ICONS[route.name];
            const iconName = focused ? icons?.filled : icons?.outline;
            return (
              <Ionicons
                name={iconName ?? 'help-outline'}
                size={size}
                color={focused ? colors.text : colors.textMuted}
              />
            );
          },
        })}
      >
        <Tab.Screen name="Dashboard" component={DashboardScreen} options={{ title: 'Dashboard' }} />
        <Tab.Screen name="Harvest" component={HarvestScreen} options={{ title: 'Harvest Log' }} />
        <Tab.Screen name="Pickup" component={PickupScreen} options={{ title: 'Pickups' }} />
        <Tab.Screen name="Moisture" component={MoistureScreen} options={{ title: 'Moisture' }} />
        <Tab.Screen name="Bookings" component={BookingsScreen} options={{ title: 'Bookings' }} />
        <Tab.Screen name="Reports" component={ReportsScreen} options={{ title: 'Reports' }} />
        {/* Screens accessible via the drawer but not the bottom bar */}
        <Tab.Screen name="Drying" component={DryingScreen} options={{ tabBarItemStyle: { display: 'none' }, title: 'Drying' }} />
        <Tab.Screen name="Outturn" component={OutturnScreen} options={{ tabBarItemStyle: { display: 'none' }, title: 'Outturn Statements' }} />
        <Tab.Screen name="Payments" component={PaymentsScreen} options={{ tabBarItemStyle: { display: 'none' }, title: 'Payments' }} />
        <Tab.Screen name="Season" component={SeasonScreen} options={{ tabBarItemStyle: { display: 'none' }, title: 'Season' }} />
        <Tab.Screen name="Settings" component={SettingsScreen} options={{ tabBarItemStyle: { display: 'none' }, title: 'Settings' }} />
      </Tab.Navigator>

      <DrawerMenu
        visible={drawerOpen}
        onClose={closeDrawer}
        onNavigate={handleNavigate}
        onWhatsNew={() => { closeDrawer(); setTimeout(() => setChangelogOpen(true), 250); }}
        onTutorial={() => { closeDrawer(); setTimeout(() => setTutorialOpen(true), 250); }}
      />

      <ChangelogModal forceVisible={changelogOpen} onClose={() => setChangelogOpen(false)} />
      <TutorialModal visible={tutorialOpen} onClose={() => setTutorialOpen(false)} />

      <StatusBar style="dark" />
    </NavigationContainer>
  );
}

export default function App() {
  const [fontsLoaded] = useFonts({
    DMSans_400Regular,
    DMSans_500Medium,
    Poppins_600SemiBold,
    Poppins_700Bold,
  });

  if (!fontsLoaded) return null;

  return (
    <SafeAreaProvider>
      <AppProvider>
        <AppContent />
        <UpdatePrompt />
      </AppProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  loading: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: colors.background,
  },
});
