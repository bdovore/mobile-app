/* Copyright 2021-2025 Joachim Pouderoux, Thomas Cohu & Association BDovore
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

import React, { useEffect, useState } from 'react';
import { Alert, Platform, Pressable, Share, StyleSheet, Text, View, useColorScheme } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { createStackNavigator } from '@react-navigation/stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { useRoute, getFocusedRouteNameFromRoute } from '@react-navigation/native';
import SplashScreen from 'react-native-splash-screen';

import { bdovored, bdovorlightred, CommonStyles } from '../styles/CommonStyles';
import { Icon } from '../components/Icon';
import { getMenuTheme, TabBarHeight } from '../styles/MenuTheme';
import * as APIManager from '../api/APIManager';
import * as AuthManager from '../api/AuthManager';
import SettingsManager from '../api/SettingsManager';
import * as Helpers from '../api/Helpers';
import AlbumScreenBase from '../screens/AlbumScreen';
import AuteurScreenBase from '../screens/AuteurScreen';
import BarcodeScannerBase from '../screens/BarcodeScanner';
import CollectionPanel from '../panels/CollectionPanel';
import CollectionScreenBase from '../screens/CollectionScreen';
import CommentsScreenBase from '../screens/CommentsScreen';
import DashboardScreenBase from '../screens/DashboardScreen';
import ImageScreenBase from '../screens/ImageScreen';
import LoginScreenBase from '../screens/LoginScreen';
import BurgerMenuPanel from '../panels/BurgerMenuPanel';
import NewsScreenBase from '../screens/NewsScreen';
import SearchScreenBase from '../screens/SearchScreen';
import { HeaderPresentationToggle } from '../components/PresentationToggle';
import { HeaderButton } from '../components/IconButton';
import SerieScreenBase from '../screens/SerieScreen';
import CollectionStatScreenBase from '../screens/CollectionStatScreen';
import ToCompleteScreenBase from '../screens/ToCompleteScreen';
import WishlistScreenBase from '../screens/WishlistScreen';
import { getAlbumScreenId, getAuteurScreenId, getSerieScreenId } from './ScreenIds';
import { withScreenContainer } from '../components/ScreenContainer';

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
const CommentsStack = createStackNavigator();

const ShareIconName = Platform.OS == 'ios' ? 'Ionicons/share-outline' : 'Ionicons/share-social-outline';

const onShareCollectionPress = () => {

  const shareCollection = () => {
    const url = APIManager.bdovoreBaseURL + '/guest?user=' + Helpers.getLoggedUserid();
    Share.share({
      message: url,
      url: url
    });
  }

  if (global.openCollection) {
    shareCollection();
  } else {
    Alert.alert('Partager ma collection',
      'Le lien partagé ne fonctionnera qu\'après avoir autorisé la consultation de ' +
      'votre collection par d\'autres utilisateurs dans Compte > Mon profil.',
      [{
        text: "Oui",
        onPress: () => shareCollection()
      }, {
        text: "Annuler",
        onPress: () => { },
        style: "cancel"
      }],
      { cancelable: true });
  }
}

const onShareSeriePress = async (item) => {
  const url = APIManager.bdovoreBaseURL + '/serie-bd-' + item.ID_SERIE;
  Share.share({
    message: url,
    url: url
  });
}

const shareAlbumButton = (item) => {
  return (
    <HeaderButton icon={ShareIconName} onPress={() => onShareAlbumPress(item)} accessibilityLabel='Partager' style={{ marginRight: 12 }} />
  );
}

const onShareAlbumPress = async (item) => {
  const url = APIManager.bdovoreBaseURL + '/Album?id_tome=' + item.ID_TOME;
  Share.share({
    message: url,
    url: url
  });
}

const onShareAuthorPress = async (item) => {
  const url = APIManager.bdovoreBaseURL + '/auteur-bd-' + item.ID_AUTEUR;
  Share.share({
    message: url,
    url: url
  });
}

const shareCollectionButton = () => {
  return (
    <HeaderButton icon={ShareIconName} onPress={onShareCollectionPress} accessibilityLabel='Partager' style={{ marginRight: 12 }} />
  );
}

const shareSerieButton = (item) => {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', marginRight: 12 }}>
      <HeaderPresentationToggle />
      <HeaderButton icon={ShareIconName} onPress={() => onShareSeriePress(item)} accessibilityLabel='Partager' />
    </View>
  );
}

const authorScreenButtons = (route, navigation, item) => {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', marginRight: 12 }}>
      <HeaderPresentationToggle />
      <HeaderButton icon={ShareIconName} onPress={() => onShareAuthorPress(item)} accessibilityLabel='Partager' />
    </View>
  );
}

const headerCommonOptions = {
  headerTruncatedBackTitle: '',
  headerShadowVisible: false,
  headerTitleStyle: { fontWeight: '700' },
  // Le titre se réduit pour laisser toute leur place aux boutons : sur iOS,
  // les deux côtés doivent garder leur largeur, sinon le libellé du bouton
  // retour déborde sur le titre centré.
  // il vaut mieux masquer le label sur ios sinon le titre n'est quasiment pas affiché dans la plupart des cas
  headerBackTitleVisible: Platform.OS === 'ios' ? false : undefined,
  
  headerTitleContainerStyle: { flexShrink: 1 },
  headerLeftContainerStyle: { flexBasis: 'auto' },
  headerRightContainerStyle: { flexBasis: 'auto' },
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

function CollectionScreens({ route, navigation }) {
  // Re-render (header and tab colors) when the system theme changes
  useColorScheme();

  const [collectionGenre, setCollectionGenre] = useState(0);
  const [showCollectionChooser, setShowCollectionChooser] = useState(false);
  const [showSettingsPanel, setShowSettingsPanel] = useState(false);

  const onDashboardScreenPress = (userid) => {
    navigation.push('Dashboard', { userid });
  }

  const onStatScreenPress = (userid) => {
    navigation.push('CollectionStat', { userid });
  }

  const onCollectionGenrePress = () => {
    setShowCollectionChooser(!showCollectionChooser);
  }

  const settingsButton = (route, navigation) => {
    return (
      <View style={{ flexDirection: 'row', alignItems: 'center', marginRight: 12 }}>
        <HeaderButton icon='AntDesign/dashboard' onPress={() => onDashboardScreenPress(Helpers.getLoggedUserid())} accessibilityLabel='Tableau de bord' />

          <HeaderButton icon='Ionicons/stats-chart-outline' onPress={() => onStatScreenPress(Helpers.getLoggedUserid())} accessibilityLabel='Statistiques' />

        <HeaderButton icon='Ionicons/library-outline' onPress={onCollectionGenrePress} active={collectionGenre != 0} accessibilityLabel='Collection à afficher' />

        <CollectionPanel route={route}
          navigation={navigation}
          isVisible={showCollectionChooser}
          visibleSetter={setShowCollectionChooser}
          collectionGenre={collectionGenre}
          setCollectionGenre={setCollectionGenre} />
      </View>
    );
  }

  return (
    <CollectionStack.Navigator detachInactiveScreens={false} screenOptions={global.isDarkMode ? darkStackOptions : defaultStackOptions}>
      <CollectionStack.Screen name='Ma collection '
        component={CollectionScreen}
        options={({ route }) => {
          route.params = { collectionGenre: collectionGenre };
          return {
            //headerLeft: () => accountButton(navigation),
            headerRight: () => settingsButton(route, navigation),
          };
        }} />
      <CollectionStack.Screen name='Dashboard' component={DashboardScreen}
        options={({ route }) => ({
          title: 'Tableau de bord',
          headerRight: () => shareCollectionButton()
        })} />
        <CollectionStack.Screen name='CollectionStat' component={CollectionStatScreen}
        options={({ route }) => ({
          title: 'Statistiques de la collection',
          headerRight: () => shareCollectionButton()
        })} />
      <CollectionStack.Screen name='Serie' component={SerieScreen} getId={getSerieScreenId}
        options={({ route }) => ({
          title: route.params.item?.NOM_SERIE,
          headerRight: () => shareSerieButton(route.params.item)
        })} />
      <CollectionStack.Screen name='Album' component={AlbumScreen} getId={getAlbumScreenId}
        options={({ route }) => ({
          title: route.params.item?.TITRE_TOME,
          headerRight: () => shareAlbumButton(route.params.item)
        })} />
      <CollectionStack.Screen name='Auteur' component={AuteurScreen} getId={getAuteurScreenId}
        options={({ route, navigation }) => ({
          title: Helpers.reverseAuteurName(route.params.author?.PSEUDO),
          headerRight: () => authorScreenButtons(route, navigation, route.params.author)
        })} />
      <CollectionStack.Screen name='BarcodeScanner' component={BarcodeScanner}
        options={({ title: 'Scan code-barre' })} />
    </CollectionStack.Navigator>
  );
}

function WishlistScreens({ navigation }) {
  // Re-render (header and tab colors) when the system theme changes
  useColorScheme();

  const [collectionGenre, setCollectionGenre] = useState(0);
  const [showCollectionChooser, setShowCollectionChooser] = useState(false);

  const onCollectionGenrePress = () => {
    setShowCollectionChooser(!showCollectionChooser);
  }

  const onShareWishlistPress = () => {

    const shareWishlist = () => {
      const url = APIManager.bdovoreBaseURL + '/guest/wishlist?user=' + Helpers.getUserid();
      Share.share({
        message: url,
        url: url
      });
    }

    if (global.openCollection) {
      shareWishlist();
    } else {
      Alert.alert('Partager ma wishlist',
        'Le lien partagé ne fonctionnera que si vous avez autorisé la consultation de ' +
        'votre collection par d\'autres utilisateurs dans Compte > Mon profil.',
        [{
          text: "Oui",
          onPress: () => shareWishlist()
        }, {
          text: "Annuler",
          onPress: () => { },
          style: "cancel"
        }],
        { cancelable: true });
    }
  }


  const settingsButton = (route, navigation) => {
    return (
      <View style={{ flexDirection: 'row', alignItems: 'center', marginRight: 12 }}>
        <HeaderButton icon={ShareIconName} onPress={onShareWishlistPress} accessibilityLabel='Partager' />
        <HeaderButton icon='Ionicons/library-outline' onPress={onCollectionGenrePress} active={collectionGenre != 0} accessibilityLabel='Collection à afficher' />

        <CollectionPanel route={route}
          navigation={navigation}
          isVisible={showCollectionChooser}
          visibleSetter={setShowCollectionChooser}
          collectionGenre={collectionGenre}
          setCollectionGenre={setCollectionGenre} />
      </View>
    );
  }

  return (
    <WishlistStack.Navigator detachInactiveScreens={false} screenOptions={global.isDarkMode ? darkStackOptions : defaultStackOptions}>
      <WishlistStack.Screen name='Mes envies'
        component={WishlistScreen}
        options={({ route }) => {
          route.params = { collectionGenre: collectionGenre };
          return {
            headerRight: () => settingsButton(route, navigation),
          };
        }}
      />
      <WishlistStack.Screen name='Serie' component={SerieScreen} getId={getSerieScreenId}
        options={({ route }) => ({
          title: route.params.item?.NOM_SERIE,
          headerRight: () => shareSerieButton(route.params.item)
        })} />
      <WishlistStack.Screen name='Album' component={AlbumScreen} getId={getAlbumScreenId}
        options={({ route }) => ({
          title: route.params.item?.TITRE_TOME,
          headerRight: () => shareAlbumButton(route.params.item)
        })} />
      <WishlistStack.Screen name='Auteur' component={AuteurScreen} getId={getAuteurScreenId}
        options={({ route, navigation }) => ({
          title: Helpers.reverseAuteurName(route.params.author?.PSEUDO),
          headerRight: () => authorScreenButtons(route, navigation, route.params.author)
        })} />
    </WishlistStack.Navigator>
  );
}

function ToCompleteScreens({ navigation }) {
  // Re-render (header and tab colors) when the system theme changes
  useColorScheme();

  const [collectionGenre, setCollectionGenre] = useState(0);
  const [showCollectionChooser, setShowCollectionChooser] = useState(false);

  const onCollectionGenrePress = () => {
    setShowCollectionChooser(!showCollectionChooser);
  }

  const settingsButton = (route, navigation) => {
    return (
      <View style={{ flexDirection: 'row', alignItems: 'center', marginRight: 12 }}>
        <HeaderButton icon='Ionicons/library-outline' onPress={onCollectionGenrePress} active={collectionGenre != 0} accessibilityLabel='Collection à afficher' />

        <CollectionPanel route={route}
          navigation={navigation}
          isVisible={showCollectionChooser}
          visibleSetter={setShowCollectionChooser}
          collectionGenre={collectionGenre}
          setCollectionGenre={setCollectionGenre} />
      </View>
    );
  }

  return (
    <ToCompleteStack.Navigator detachInactiveScreens={false} screenOptions={global.isDarkMode ? darkStackOptions : defaultStackOptions}>
      <ToCompleteStack.Screen name='Albums manquants'
        component={ToCompleteScreen}
        options={({ route }) => {
          route.params = { collectionGenre: collectionGenre };
          return {
            headerRight: () => settingsButton(route, navigation),
          };
        }} />
      <ToCompleteStack.Screen name='Serie' component={SerieScreen} getId={getSerieScreenId}
        options={({ route }) => ({
          title: route.params.item?.NOM_SERIE,
          headerRight: () => shareSerieButton(route.params.item)
        })} />
      <ToCompleteStack.Screen name='Album' component={AlbumScreen} getId={getAlbumScreenId}
        options={({ route }) => ({
          title: route.params.item?.TITRE_TOME,
          headerRight: () => shareAlbumButton(route.params.item)
        })} />
      <ToCompleteStack.Screen name='Auteur' component={AuteurScreen} getId={getAuteurScreenId}
        options={({ route, navigation }) => ({
          title: Helpers.reverseAuteurName(route.params.author?.PSEUDO),
          headerRight: () => authorScreenButtons(route, navigation, route.params.author)
        })} />
    </ToCompleteStack.Navigator>
  );
}

function NewsScreens({ navigation }) {
  // Re-render (header and tab colors) when the system theme changes
  useColorScheme();
  const [collectionGenre, setCollectionGenre] = useState(1);
  const [showCollectionChooser, setShowCollectionChooser] = useState(false);

  const onCollectionGenrePress = () => {
    setShowCollectionChooser(!showCollectionChooser);
  }

  const settingsButton = (route, navigation) => {
    return (
      <View style={{ flexDirection: 'row', alignItems: 'center', marginRight: 12 }}>

        <HeaderButton icon='Ionicons/library-outline' onPress={onCollectionGenrePress} active={collectionGenre != 0} accessibilityLabel='Collection à afficher' />

        <CollectionPanel route={route}
          navigation={navigation}
          isVisible={showCollectionChooser}
          visibleSetter={setShowCollectionChooser}
          collectionGenre={collectionGenre}
          setCollectionGenre={setCollectionGenre}
          noAllEntry={true} />
      </View>
    );
  }

  return (
    <NewsStack.Navigator detachInactiveScreens={false} screenOptions={global.isDarkMode ? darkStackOptions : defaultStackOptions}>
      <NewsStack.Screen name='Actualité ' component={NewsScreen}
        options={({ route }) => {
          route.params = { collectionGenre: collectionGenre };
          return {
            headerRight: () => settingsButton(route, navigation),
          };
        }} />
      <NewsStack.Screen name='Album' component={AlbumScreen} getId={getAlbumScreenId}
        options={({ route }) => ({
          title: route.params.item?.TITRE_TOME,
          headerRight: () => shareAlbumButton(route.params.item)
        })} />
      <NewsStack.Screen name='Serie' component={SerieScreen} getId={getSerieScreenId}
        options={({ route }) => ({
          title: route.params.item?.NOM_SERIE,
          headerRight: () => shareSerieButton(route.params.item)
        })} />
      <NewsStack.Screen name='Auteur' component={AuteurScreen} getId={getAuteurScreenId}
        options={({ route, navigation }) => ({
          title: Helpers.reverseAuteurName(route.params.author?.PSEUDO),
          headerRight: () => authorScreenButtons(route, navigation, route.params.author)
        })} />
    </NewsStack.Navigator>
  );
}

function SearchScreens({ navigation }) {
  // Re-render (header and tab colors) when the system theme changes
  useColorScheme();
  return (
    <SearchStack.Navigator detachInactiveScreens={false} screenOptions={global.isDarkMode ? darkStackOptions : defaultStackOptions}>
      <SearchStack.Screen name='Rechercher ' component={SearchScreen} />
      <SearchStack.Screen name='Serie' component={SerieScreen} getId={getSerieScreenId}
        options={({ route }) => ({
          title: route.params.item?.NOM_SERIE,
          headerRight: () => shareSerieButton(route.params.item)
        })} />
      <SearchStack.Screen name='Album' component={AlbumScreen} getId={getAlbumScreenId}
        options={({ route }) => ({
          title: route.params.item?.TITRE_TOME,
          headerRight: () => shareAlbumButton(route.params.item)
        })} />
      <SearchStack.Screen name='Auteur' component={AuteurScreen} getId={getAuteurScreenId}
        options={({ route, navigation }) => ({
          title: Helpers.reverseAuteurName(route.params.author?.PSEUDO),
          headerRight: () => authorScreenButtons(route, navigation, route.params.author)
        })} />
      <SearchStack.Screen name='BarcodeScanner' component={BarcodeScanner}
        options={({ title: 'Scan code-barre' })} />
    </SearchStack.Navigator>
  );
}

function CollectionStatScreens({ navigation }) {
  // Re-render (header and tab colors) when the system theme changes
  useColorScheme();
  return (
    <StatsStack.Navigator detachInactiveScreens={false} screenOptions={global.isDarkMode ? darkStackOptions : defaultStackOptions}>
      <StatsStack.Screen name='Statistiques de la Collection' component={CollectionStatScreen} />
    </StatsStack.Navigator>
  );
}

function CommentsScreens({ navigation }) {
  // Re-render (header and tab colors) when the system theme changes
  useColorScheme();
  return (
    <CommentsStack.Navigator detachInactiveScreens={false} screenOptions={global.isDarkMode ? darkStackOptions : defaultStackOptions}>
      <CommentsStack.Screen name='Comments' component={CommentsScreen}
        options={({ route }) => ({
          title: 'Dernières critiques',
        })} />
      <CommentsStack.Screen name='Serie' component={SerieScreen} getId={getSerieScreenId}
        options={({ route }) => ({
          title: route.params.item?.NOM_SERIE,
          headerRight: () => shareSerieButton(route.params.item)
        })} />
      <CommentsStack.Screen name='Album' component={AlbumScreen} getId={getAlbumScreenId}
        options={({ route }) => ({
          title: route.params.item?.TITRE_TOME,
          headerRight: () => shareAlbumButton(route.params.item)
        })} />
      <CommentsStack.Screen name='Auteur' component={AuteurScreen} getId={getAuteurScreenId}
        options={({ route, navigation }) => ({
          title: Helpers.reverseAuteurName(route.params.author?.PSEUDO),
          headerRight: () => authorScreenButtons(route, navigation, route.params.author)
        })} />
    </CommentsStack.Navigator>
  )
}

function CoreTab() {
  // Re-render (header and tab colors) when the system theme changes
  useColorScheme();

  const [showBurgerMenuPanel, setShowBurgerMenuPanel] = useState(false);
  const route = useRoute();
  const routeName = getFocusedRouteNameFromRoute(route) ?? '';


  const isMoreItemEnabled = () => {
    if (showBurgerMenuPanel) return true;
    //console.log("route: " + routeName);
    switch (routeName) {
      case 'Critiques':
      case 'CollectionStat':
        return true;
      default:
        break;
    }
    return false;
  }

  const onToggleBurgerMenuPanel = () => {
    setShowBurgerMenuPanel(prevState => !prevState); // Inverse l'état actuel
  };
  const onShowBurgerMenuPanel = () => {
    setShowBurgerMenuPanel(true);
  }

  const theme = getMenuTheme();
  const insets = useSafeAreaInsets();

  // Tab icon: outlined when inactive, filled on a tinted pill when active
  const getIcon = (icon, params, activeIcon = icon, active = params.focused) => (
    <View style={[tabStyles.iconPill, active && { backgroundColor: theme.activeBg }]}>
      <Icon name={active ? activeIcon : icon} color={active ? theme.accent : theme.muted} size={22} />
    </View>
  );

  return (
    <View style={{ flex: 1 }}>
    <Tab.Navigator
      initialRouteName='Ma collection'
      screenOptions={{
        gestureEnabled: false,
        headerShown: false,
        tabBarActiveTintColor: theme.accent,
        tabBarInactiveTintColor: theme.muted,
        tabBarLabel: ({ focused, color, children }) =>
          <Text numberOfLines={1} style={[tabStyles.label, { color, fontWeight: focused ? '600' : '500' }]}>{children}</Text>,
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
      animationEnabled={true}
    >
        <Tab.Screen
          name='Ma collection'
          component={CollectionScreens}
          options={{
            headerShown: false,
            tabBarIcon: (p) => {
              return getIcon('Ionicons/home-outline', p, 'Ionicons/home');
            }
          }}
        />
        <Tab.Screen
          name='Wishlist'
          component={WishlistScreens}
          options={{
            headerShown: false,
            tabBarIcon: (p) => {
              return getIcon('Ionicons/heart-outline', p, 'Ionicons/heart');
            }
          }}
        />
        <Tab.Screen
          name='A compléter'
          component={ToCompleteScreens}
          options={{
            headerShown: false,
            title: 'À compléter',
            tabBarIcon: (p) => {
              return getIcon('puzzle-outline', p, 'puzzle');
            }
          }}
        />
        <Tab.Screen
          name='Actualité'
          component={NewsScreens}
          options={{
            headerShown: false,
            tabBarIcon: (p) => {
              return getIcon('Ionicons/megaphone-outline', p, 'Ionicons/megaphone');
            }
          }}
        />
        <Tab.Screen
          name='Rechercher'
          component={SearchScreens}
          options={{
            headerShown: false,
            tabBarIcon: (p) => {
              return getIcon('Ionicons/search-outline', p, 'Ionicons/search');
            }
          }}
        />

        {/***** HAMBURGER TABS *****/}

        <Tab.Screen
          name='Plus'
          component={SearchScreens}
          options={{
            tabBarButton: ({ onPress, onLongPress, ...props }) => <Pressable {...props}
              onLongPress={onToggleBurgerMenuPanel}
              onPress={onToggleBurgerMenuPanel} />,
            tabBarLabel: () => <Text style={[tabStyles.label, {
              color: isMoreItemEnabled() ? theme.accent : theme.muted,
              fontWeight: isMoreItemEnabled() ? '600' : '500',
            }]}>Plus</Text>,
            tabBarIcon: (p) => {
              return getIcon('dots-horizontal-circle-outline', p, 'dots-horizontal-circle', isMoreItemEnabled());
            }
          }}
        />
        <Tab.Screen
          name='CollectionStat'
          component={CollectionStatScreens}
          options={{
            // Hidden tab, only reached from the Plus menu
            tabBarButton: () => null,
            tabBarItemStyle: { display: 'none' },
          }}
        />
        <Tab.Screen
          name='Critiques'
          component={CommentsScreens}
          options={{
            headerShown: false,
            // Hidden tab, only reached from the Plus menu
            tabBarButton: () => null,
            tabBarItemStyle: { display: 'none' },
          }}
        />
      </Tab.Navigator>

      <BurgerMenuPanel
        isVisible={showBurgerMenuPanel}
        visibleSetter={setShowBurgerMenuPanel} />

    </View>
  );
}

const tabStyles = StyleSheet.create({
  item: {
    paddingVertical: 0,
  },
  iconPill: {
    width: 48,
    height: 28,
    borderRadius: 14,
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
  return (AuthManager.hasSession() || global.forceOffline) ? 'CoreTab' : 'Login';
}

function MainTab() {
  const [initialRouteName, setInitialRouteName] = useState(null);

  useEffect(() => {
    let active = true;
    SettingsManager.whenLoaded().then(() => {
      if (active) {
        setInitialRouteName(getInitialRouteName());
      }
    });
    return () => { active = false; };
  }, []);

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
    <RootStack.Navigator initialRouteName={initialRouteName} screenOptions={{ presentation: "modal", headerShown: false }} >

      <RootStack.Screen name="CoreTab" component={CoreTab} />
      <RootStack.Screen name="Login" component={LoginScreen} />
      <RootStack.Screen name="Image" component={ImageScreen} />
    </RootStack.Navigator>
  );
}

export default MainTab;
