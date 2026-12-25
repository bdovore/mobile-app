/* Copyright 2021-2026 Joachim Pouderoux, Thomas Cohu & Association BDovore
 *
 * Redistribution and use in source and binary forms, with or without modification,
 * are permitted provided that the following conditions are met:
 *
 * 1. Redistributions of source code must retain the above copyright notice,
 *    this list of conditions and the following disclaimer.
 *
 * 2. Redistributions in binary form must reproduce the above copyright notice,
 *    this list of conditions and the following disclaimer in the documentation
 *    and/or other materials provided with the distribution.
 *
 * 3. Neither the name of the copyright holder nor the names of its contributors
 *    may be used to endorse or promote products derived from this software without
 *    specific prior written permission.
 *
 * THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS "AS IS" AND
 * ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE IMPLIED
 * WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE ARE
 * DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT HOLDER OR CONTRIBUTORS BE LIABLE FOR
 * ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, OR CONSEQUENTIAL DAMAGES
 * (INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR SERVICES;
 * LOSS OF USE, DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER CAUSED AND ON
 * ANY THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY, OR TORT
 * (INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE OF THIS
 * SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.
 */

import React, {useEffect, useState} from 'react';
import {
  AppState,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  useColorScheme,
} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {createStackNavigator} from '@react-navigation/stack';
import {createBottomTabNavigator} from '@react-navigation/bottom-tabs';
import {useRoute, getFocusedRouteNameFromRoute} from '@react-navigation/native';
import SplashScreen from 'react-native-splash-screen';

import {bdovored, bdovorlightred} from '../styles/CommonStyles';
import {Icon} from '../components/Icon';
import {getMenuTheme, TabBarHeight} from '../styles/MenuTheme';
import * as APIManager from '../api/APIManager';
import * as AuthManager from '../api/AuthManager';
import {startPendingScansProcessing} from '../api/PendingScans';
import SettingsManager from '../api/SettingsManager';
import * as Helpers from '../api/Helpers';
import {
  ShareIconName,
  onShareCollectionPress,
  shareUrl,
} from '../api/ShareManager';
import AlbumScreenBase from '../screens/AlbumScreen';
import AuteurScreenBase from '../screens/AuteurScreen';
import BarcodeScannerBase from '../screens/BarcodeScanner';
import CollectionPanel from '../panels/CollectionPanel';
import {CollectionGenreHeaderTitle} from '../components/CollectionGenreBadge';
import CollectionScreenBase from '../screens/CollectionScreen';
import CommentsScreenBase from '../screens/CommentsScreen';
import DashboardScreenBase from '../screens/DashboardScreen';
import ImageScreenBase from '../screens/ImageScreen';
import LoginScreenBase from '../screens/LoginScreen';
import LoansScreenBase from '../screens/LoansScreen';
import BurgerMenuPanel from '../panels/BurgerMenuPanel';
import NewsScreenBase from '../screens/NewsScreen';
import SearchScreenBase from '../screens/SearchScreen';
import {HeaderPresentationToggle} from '../components/PresentationToggle';
import {HeaderButton} from '../components/IconButton';
import SerieScreenBase from '../screens/SerieScreen';
import CollectionStatScreenBase from '../screens/CollectionStatScreen';
import ToCompleteScreenBase from '../screens/ToCompleteScreen';
import WishlistScreenBase from '../screens/WishlistScreen';
import {
  getAlbumScreenId,
  getAuteurScreenId,
  getSerieScreenId,
} from './ScreenIds';
import {withScreenContainer} from '../components/ScreenContainer';

// Screens content is kept away from the system bars in landscape, and follows
// the system theme (see ScreenContainer)
const AlbumScreen = withScreenContainer(AlbumScreenBase);
const AuteurScreen = withScreenContainer(AuteurScreenBase);
const BarcodeScanner = withScreenContainer(BarcodeScannerBase);
const CollectionScreen = withScreenContainer(CollectionScreenBase);
const CommentsScreen = withScreenContainer(CommentsScreenBase);
const DashboardScreen = withScreenContainer(DashboardScreenBase);
const ImageScreen = withScreenContainer(ImageScreenBase);
const LoginScreen = withScreenContainer(LoginScreenBase);
const LoansScreen = withScreenContainer(LoansScreenBase);
const NewsScreen = withScreenContainer(NewsScreenBase);
const SearchScreen = withScreenContainer(SearchScreenBase);
const SerieScreen = withScreenContainer(SerieScreenBase);
const CollectionStatScreen = withScreenContainer(CollectionStatScreenBase);
const ToCompleteScreen = withScreenContainer(ToCompleteScreenBase);
const WishlistScreen = withScreenContainer(WishlistScreenBase);

// The main tab navigator
const Tab = createBottomTabNavigator();

// The stack navigators for each tab
const CollectionStack = createStackNavigator();
const WishlistStack = createStackNavigator();
const ToCompleteStack = createStackNavigator();
const NewsStack = createStackNavigator();
const SearchStack = createStackNavigator();
const StatsStack = createStackNavigator();
const DashboardStack = createStackNavigator();
const CommentsStack = createStackNavigator();
const LoansStack = createStackNavigator();

// Buttons on the right of a header
const HeaderButtons = ({children}) => (
  <View style={{flexDirection: 'row', alignItems: 'center', marginRight: 12}}>
    {children}
  </View>
);

const shareAlbumButton = item => {
  return (
    <HeaderButton
      icon={ShareIconName}
      onPress={() =>
        shareUrl(APIManager.bdovoreBaseURL + '/Album?id_tome=' + item.ID_TOME)
      }
      accessibilityLabel="Partager"
      style={{marginRight: 12}}
    />
  );
};

const shareCollectionButton = () => {
  return (
    <HeaderButton
      icon={ShareIconName}
      onPress={onShareCollectionPress}
      accessibilityLabel="Partager"
      style={{marginRight: 12}}
    />
  );
};

const shareSerieButton = item => {
  return (
    <HeaderButtons>
      <HeaderPresentationToggle />
      <HeaderButton
        icon={ShareIconName}
        onPress={() =>
          shareUrl(APIManager.bdovoreBaseURL + '/serie-bd-' + item.ID_SERIE)
        }
        accessibilityLabel="Partager"
      />
    </HeaderButtons>
  );
};

const authorScreenButtons = item => {
  return (
    <HeaderButtons>
      <HeaderPresentationToggle />
      <HeaderButton
        icon={ShareIconName}
        onPress={() =>
          shareUrl(APIManager.bdovoreBaseURL + '/auteur-bd-' + item.ID_AUTEUR)
        }
        accessibilityLabel="Partager"
      />
    </HeaderButtons>
  );
};

const headerCommonOptions = {
  headerTruncatedBackTitle: '',
  headerShadowVisible: false,
  headerTitleStyle: {fontWeight: '700'},
  // Le titre se réduit pour laisser toute leur place aux boutons : sur iOS,
  // les deux côtés doivent garder leur largeur, sinon le libellé du bouton
  // retour déborde sur le titre centré.
  // il vaut mieux masquer le label sur ios sinon le titre n'est quasiment pas affiché dans la plupart des cas
  headerBackTitleVisible: Platform.OS === 'ios' ? false : undefined,

  headerTitleContainerStyle: {flexShrink: 1},
  headerLeftContainerStyle: {flexBasis: 'auto'},
  headerRightContainerStyle: {flexBasis: 'auto'},
};

// Every stack navigator uses detachInactiveScreens={false}: on Android with the
// new architecture, the screen revealed by a back navigation is re-attached
// after the transition and goes black for a moment.

const defaultStackOptions = {
  ...headerCommonOptions,
  headerTintColor: bdovored,
};

const darkStackOptions = {
  ...headerCommonOptions,
  headerTintColor: bdovorlightred,
};

const stackOptions = () =>
  global.isDarkMode ? darkStackOptions : defaultStackOptions;

const loansScreenOptions = {title: 'Mes prêts'};

// Screens of a serie, an album and an author, which can be opened from every tab
const detailScreens = Stack => (
  <>
    <Stack.Screen
      name="Serie"
      component={SerieScreen}
      getId={getSerieScreenId}
      options={({route}) => ({
        title: route.params.item?.NOM_SERIE,
        headerRight: () => shareSerieButton(route.params.item),
      })}
    />
    <Stack.Screen
      name="Album"
      component={AlbumScreen}
      getId={getAlbumScreenId}
      options={({route}) => ({
        title: route.params.item?.TITRE_TOME,
        headerRight: () => shareAlbumButton(route.params.item),
      })}
    />
    <Stack.Screen
      name="Auteur"
      component={AuteurScreen}
      getId={getAuteurScreenId}
      options={({route}) => ({
        title: Helpers.reverseAuteurName(route.params.author?.PSEUDO),
        headerRight: () => authorScreenButtons(route.params.author),
      })}
    />
  </>
);

// Collection genre (BD, mangas, comics…) displayed by the first screen of a
// tab, and the header title (preceded by the badge of the genre) which opens
// the panel to choose it
function useCollectionGenre(initialGenre = 0, noAllEntry = false) {
  const [collectionGenre, setCollectionGenre] = useState(initialGenre);
  const [showCollectionChooser, setShowCollectionChooser] = useState(false);

  const genreTitle = (route, navigation) => props =>
    (
      <>
        <CollectionGenreHeaderTitle
          {...props}
          genre={collectionGenre}
          onPress={() => setShowCollectionChooser(show => !show)}
        />
        <CollectionPanel
          route={route}
          navigation={navigation}
          isVisible={showCollectionChooser}
          visibleSetter={setShowCollectionChooser}
          collectionGenre={collectionGenre}
          setCollectionGenre={setCollectionGenre}
          noAllEntry={noAllEntry}
        />
      </>
    );

  return [collectionGenre, genreTitle];
}

function CollectionScreens({navigation}) {
  // Re-render (header and tab colors) when the system theme changes
  useColorScheme();
  const [collectionGenre, genreTitle] = useCollectionGenre();

  return (
    <CollectionStack.Navigator
      detachInactiveScreens={false}
      screenOptions={stackOptions()}>
      <CollectionStack.Screen
        name="Ma collection "
        component={CollectionScreen}
        options={({route}) => {
          route.params = {collectionGenre: collectionGenre};
          return {
            headerTitle: genreTitle(route, navigation),
            headerRight: () => (
              <HeaderButtons>
                <HeaderButton
                  icon="monitor-dashboard"
                  onPress={() => navigation.push('Dashboard')}
                  accessibilityLabel="Tableau de bord"
                />
                <HeaderButton
                  icon="finance"
                  onPress={() => navigation.push('CollectionStat')}
                  accessibilityLabel="Statistiques"
                />
              </HeaderButtons>
            ),
          };
        }}
      />
      <CollectionStack.Screen
        name="Dashboard"
        component={DashboardScreen}
        options={{
          title: 'Tableau de bord',
          headerRight: () => shareCollectionButton(),
        }}
      />
      <CollectionStack.Screen
        name="Loans"
        component={LoansScreen}
        options={loansScreenOptions}
      />
      <CollectionStack.Screen
        name="CollectionStat"
        component={CollectionStatScreen}
        options={{
          title: 'Statistiques de la collection',
          headerRight: () => shareCollectionButton(),
        }}
      />
      {detailScreens(CollectionStack)}
      <CollectionStack.Screen
        name="BarcodeScanner"
        component={BarcodeScanner}
        options={{title: 'Scan code-barre'}}
      />
    </CollectionStack.Navigator>
  );
}

function WishlistScreens({navigation}) {
  // Re-render (header and tab colors) when the system theme changes
  useColorScheme();
  const [collectionGenre, genreTitle] = useCollectionGenre();

  return (
    <WishlistStack.Navigator
      detachInactiveScreens={false}
      screenOptions={stackOptions()}>
      <WishlistStack.Screen
        name="Mes envies"
        component={WishlistScreen}
        options={({route}) => {
          route.params = {collectionGenre: collectionGenre};
          // The share button is set by the screen: it shares the albums shown
          return {
            headerTitle: genreTitle(route, navigation),
          };
        }}
      />
      {detailScreens(WishlistStack)}
    </WishlistStack.Navigator>
  );
}

function ToCompleteScreens({navigation}) {
  // Re-render (header and tab colors) when the system theme changes
  useColorScheme();
  const [collectionGenre, genreTitle] = useCollectionGenre();

  return (
    <ToCompleteStack.Navigator
      detachInactiveScreens={false}
      screenOptions={stackOptions()}>
      <ToCompleteStack.Screen
        name="Albums manquants"
        component={ToCompleteScreen}
        options={({route}) => {
          route.params = {collectionGenre: collectionGenre};
          return {
            headerTitle: genreTitle(route, navigation),
          };
        }}
      />
      {detailScreens(ToCompleteStack)}
    </ToCompleteStack.Navigator>
  );
}

function NewsScreens({navigation}) {
  // Re-render (header and tab colors) when the system theme changes
  useColorScheme();
  // The news are always about a genre: BD by default, no "all" entry
  const [collectionGenre, genreTitle] = useCollectionGenre(1, true);

  return (
    <NewsStack.Navigator
      detachInactiveScreens={false}
      screenOptions={stackOptions()}>
      <NewsStack.Screen
        name="Actualité "
        component={NewsScreen}
        options={({route}) => {
          route.params = {collectionGenre: collectionGenre};
          return {
            headerTitle: genreTitle(route, navigation),
          };
        }}
      />
      {detailScreens(NewsStack)}
    </NewsStack.Navigator>
  );
}

function SearchScreens() {
  // Re-render (header and tab colors) when the system theme changes
  useColorScheme();
  return (
    <SearchStack.Navigator
      detachInactiveScreens={false}
      screenOptions={stackOptions()}>
      <SearchStack.Screen name="Rechercher " component={SearchScreen} />
      {detailScreens(SearchStack)}
      <SearchStack.Screen
        name="BarcodeScanner"
        component={BarcodeScanner}
        options={{title: 'Scan code-barre'}}
      />
    </SearchStack.Navigator>
  );
}

function CollectionStatScreens() {
  // Re-render (header and tab colors) when the system theme changes
  useColorScheme();
  return (
    <StatsStack.Navigator
      detachInactiveScreens={false}
      screenOptions={stackOptions()}>
      <StatsStack.Screen
        name="Statistiques de la Collection"
        component={CollectionStatScreen}
      />
    </StatsStack.Navigator>
  );
}

// Dashboard reached from the Plus menu (its magic square opens albums)
function DashboardScreens() {
  // Re-render (header and tab colors) when the system theme changes
  useColorScheme();
  return (
    <DashboardStack.Navigator
      detachInactiveScreens={false}
      screenOptions={stackOptions()}>
      <DashboardStack.Screen
        name="Tableau de bord "
        component={DashboardScreen}
        options={{
          title: 'Tableau de bord',
          headerRight: () => shareCollectionButton(),
        }}
      />
      <DashboardStack.Screen
        name="Loans"
        component={LoansScreen}
        options={loansScreenOptions}
      />
      {detailScreens(DashboardStack)}
    </DashboardStack.Navigator>
  );
}

// Loans reached from the Plus menu
function LoansScreens() {
  // Re-render (header and tab colors) when the system theme changes
  useColorScheme();
  return (
    <LoansStack.Navigator
      detachInactiveScreens={false}
      screenOptions={stackOptions()}>
      <LoansStack.Screen
        name="Mes prêts"
        component={LoansScreen}
        options={loansScreenOptions}
      />
      {detailScreens(LoansStack)}
    </LoansStack.Navigator>
  );
}

function CommentsScreens() {
  // Re-render (header and tab colors) when the system theme changes
  useColorScheme();
  return (
    <CommentsStack.Navigator
      detachInactiveScreens={false}
      screenOptions={stackOptions()}>
      <CommentsStack.Screen
        name="Comments"
        component={CommentsScreen}
        options={{title: 'Dernières critiques'}}
      />
      {detailScreens(CommentsStack)}
    </CommentsStack.Navigator>
  );
}

export function CoreTab() {
  // Re-render (header and tab colors) when the system theme changes
  useColorScheme();

  const [showBurgerMenuPanel, setShowBurgerMenuPanel] = useState(false);
  const route = useRoute();
  const routeName = getFocusedRouteNameFromRoute(route) ?? '';

  const isMoreItemEnabled = () => {
    if (showBurgerMenuPanel) {
      return true;
    }
    switch (routeName) {
      case 'Critiques':
      case 'CollectionStat':
      case 'Dashboard':
      case 'Prets':
        return true;
      default:
        break;
    }
    return false;
  };

  const onToggleBurgerMenuPanel = () => {
    setShowBurgerMenuPanel(prevState => !prevState); // Inverse l'état actuel
  };
  const theme = getMenuTheme();
  const insets = useSafeAreaInsets();

  // Tab icon: outlined when inactive, filled on a tinted pill when active
  const getIcon = (
    icon,
    params,
    activeIcon = icon,
    active = params.focused,
  ) => (
    <View
      style={[tabStyles.iconPill, active && {backgroundColor: theme.activeBg}]}>
      <Icon
        name={active ? activeIcon : icon}
        color={active ? theme.accent : theme.muted}
        size={22}
      />
    </View>
  );

  return (
    <View style={{flex: 1}}>
      <Tab.Navigator
        initialRouteName="Ma collection"
        screenOptions={{
          gestureEnabled: false,
          headerShown: false,
          tabBarActiveTintColor: theme.accent,
          tabBarInactiveTintColor: theme.muted,
          tabBarLabel: ({focused, color, children}) => (
            <Text
              numberOfLines={1}
              style={[
                tabStyles.label,
                {color, fontWeight: focused ? '600' : '500'},
              ]}>
              {children}
            </Text>
          ),
          // On wide screens, the label would be drawn beside the icon by default
          // and over it, as the icon pill is wider than the default icons
          tabBarLabelPosition: 'below-icon',
          tabBarItemStyle: tabStyles.item,
          tabBarStyle: {
            display: 'flex',
            height: TabBarHeight + insets.bottom,
            paddingTop: 6,
            paddingBottom: insets.bottom + 6,
            borderTopWidth: StyleSheet.hairlineWidth,
            borderTopColor: theme.separator,
            elevation: 0,
          },
        }}
        animationEnabled={true}>
        <Tab.Screen
          name="Ma collection"
          component={CollectionScreens}
          options={{
            headerShown: false,
            tabBarItemStyle: tabStyles.wideItem,
            tabBarIcon: p => {
              return getIcon('Ionicons/library-outline', p, 'Ionicons/library');
            },
          }}
        />
        <Tab.Screen
          name="Wishlist"
          component={WishlistScreens}
          options={{
            headerShown: false,
            tabBarIcon: p => {
              return getIcon('Ionicons/heart-outline', p, 'Ionicons/heart');
            },
          }}
        />
        <Tab.Screen
          name="A compléter"
          component={ToCompleteScreens}
          options={{
            headerShown: false,
            title: 'À compléter',
            tabBarIcon: p => {
              return getIcon('puzzle-outline', p, 'puzzle');
            },
          }}
        />
        <Tab.Screen
          name="Actualité"
          component={NewsScreens}
          options={{
            headerShown: false,
            tabBarIcon: p => {
              return getIcon(
                'Ionicons/newspaper-outline',
                p,
                'Ionicons/newspaper',
              );
            },
          }}
        />
        <Tab.Screen
          name="Rechercher"
          component={SearchScreens}
          options={{
            headerShown: false,
            tabBarIcon: p => {
              return getIcon('Ionicons/search-outline', p, 'Ionicons/search');
            },
          }}
        />

        {/***** HAMBURGER TABS *****/}

        <Tab.Screen
          name="Plus"
          component={SearchScreens}
          options={{
            tabBarItemStyle: tabStyles.narrowItem,
            tabBarButton: ({onPress, onLongPress, ...props}) => (
              <Pressable
                {...props}
                onLongPress={onToggleBurgerMenuPanel}
                onPress={onToggleBurgerMenuPanel}
              />
            ),
            tabBarLabel: () => (
              <Text
                style={[
                  tabStyles.label,
                  {
                    color: isMoreItemEnabled() ? theme.accent : theme.muted,
                    fontWeight: isMoreItemEnabled() ? '600' : '500',
                  },
                ]}>
                Plus
              </Text>
            ),
            tabBarIcon: p => {
              return getIcon(
                'dots-horizontal-circle-outline',
                p,
                'dots-horizontal-circle',
                isMoreItemEnabled(),
              );
            },
          }}
        />
        <Tab.Screen
          name="Dashboard"
          component={DashboardScreens}
          options={{
            // Hidden tab, only reached from the Plus menu
            tabBarButton: () => null,
            tabBarItemStyle: {display: 'none'},
          }}
        />
        <Tab.Screen
          name="CollectionStat"
          component={CollectionStatScreens}
          options={{
            // Hidden tab, only reached from the Plus menu
            tabBarButton: () => null,
            tabBarItemStyle: {display: 'none'},
          }}
        />
        <Tab.Screen
          name="Prets"
          component={LoansScreens}
          options={{
            // Hidden tab, only reached from the Plus menu
            tabBarButton: () => null,
            tabBarItemStyle: {display: 'none'},
          }}
        />
        <Tab.Screen
          name="Critiques"
          component={CommentsScreens}
          options={{
            headerShown: false,
            // Hidden tab, only reached from the Plus menu
            tabBarButton: () => null,
            tabBarItemStyle: {display: 'none'},
          }}
        />
      </Tab.Navigator>

      <BurgerMenuPanel
        isVisible={showBurgerMenuPanel}
        visibleSetter={setShowBurgerMenuPanel}
      />
    </View>
  );
}

// The tabs share the width according to their label: « Ma collection » takes
// the room « Plus » does not need, so that it is not cut on a 384 dp screen
export const TabFlex = {wide: 1.2, narrow: 0.8};

export const tabStyles = StyleSheet.create({
  item: {
    paddingVertical: 0,
  },
  wideItem: {
    paddingVertical: 0,
    flex: TabFlex.wide,
  },
  narrowItem: {
    paddingVertical: 0,
    flex: TabFlex.narrow,
  },
  iconPill: {
    width: 48,
    height: 28,
    borderRadius: 14,
    // Without it, Android draws the pill of the Plus tab with square corners
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: {
    fontSize: 10.5,
    fontWeight: '500',
    marginTop: 2,
  },
});

const RootStack = createStackNavigator();

// Screen to show at startup: the login screen when there is no session (and
// the offline mode was not chosen), so that the local collection of a
// disconnected account is never shown before it.
export function getInitialRouteName() {
  return AuthManager.hasSession() || global.forceOffline ? 'CoreTab' : 'Login';
}

function MainTab() {
  const [initialRouteName, setInitialRouteName] = useState(null);

  useEffect(() => {
    let active = true;
    SettingsManager.whenLoaded().then(() => {
      if (active) {
        setInitialRouteName(getInitialRouteName());
        AuthManager.checkServerCollection();
      }
    });
    // The collection may have been changed from the website meanwhile
    const appState = AppState.addEventListener('change', state => {
      if (state === 'active' && global.settingsLoaded) {
        AuthManager.checkServerCollection();
      }
    });
    return () => {
      active = false;
      appState.remove();
    };
  }, []);

  // The codes scanned without connection are added once it is back
  useEffect(() => startPendingScansProcessing(), []);

  useEffect(() => {
    if (initialRouteName) {
      SplashScreen.hide();
    }
  }, [initialRouteName]);

  // The splash screen stays visible while the session is loaded
  if (!initialRouteName) {
    return null;
  }

  return (
    <RootStack.Navigator
      initialRouteName={initialRouteName}
      screenOptions={{presentation: 'modal', headerShown: false}}>
      <RootStack.Screen name="CoreTab" component={CoreTab} />
      <RootStack.Screen name="Login" component={LoginScreen} />
      <RootStack.Screen name="Image" component={ImageScreen} />
    </RootStack.Navigator>
  );
}

export default MainTab;
