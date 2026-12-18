import React, { useEffect, useRef, useState } from 'react';
import {
  Animated,
  BackHandler,
  Image,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from 'react-native';
import { SvgXml } from 'react-native-svg';
import Icon from '../components/Icon';
import { ONBOARDING_ILLUSTRATIONS as ART } from '../components/onboarding/illustrations';
import { colors } from '../theme';

// Parcours d'accueil, affiché au premier lancement avant la connexion
const SLIDES = [
  {
    key: 'welcome',
    art: ART.welcome,
    eyebrow: 'Bienvenue sur Anggelos',
    title: 'Livraison et déménagement, simplement',
    text: 'Envoyez un colis ou déménagez vos affaires en quelques secondes : un livreur ou un déménageur s\'en charge jusqu\'à destination.',
  },
  {
    key: 'order',
    art: ART.order,
    eyebrow: 'Étape 1 · La commande',
    title: 'Lancez votre demande',
    text: 'Colis ou déménagement : placez le départ et l\'arrivée sur la carte, choisissez moto, voiture, van ou camion. Le prix s\'affiche tout de suite.',
  },
  {
    key: 'pickup',
    art: ART.pickup,
    eyebrow: 'Étape 2 · La prise en charge',
    title: 'Un livreur proche arrive',
    text: 'Les livreurs autour de vous, ou les déménageurs de la ville, reçoivent votre demande. Celui qui l\'accepte vient au point de départ.',
  },
  {
    key: 'delivered',
    art: ART.delivered,
    eyebrow: 'Étape 3 · La livraison',
    title: 'Livré à bon port',
    text: 'Suivez le livreur en direct sur la carte jusqu\'à la destination. Le paiement se fait à la livraison.',
  },
];

// Proportions des illustrations (viewBox 320 × 260)
const ART_RATIO = 260 / 320;

export default function OnboardingScreen({ onDone }) {
  const { width, height } = useWindowDimensions();
  const listRef = useRef(null);
  const scrollX = useRef(new Animated.Value(0)).current;
  const [index, setIndex] = useState(0);
  const [listHeight, setListHeight] = useState(0);

  const isLast = index === SLIDES.length - 1;
  // L'illustration occupe la largeur, sans dépasser ~42 % de la hauteur sur les petits écrans
  const artWidth = Math.min(width - 48, (height * 0.42) / ART_RATIO);

  const goTo = (i) => {
    listRef.current?.scrollToOffset({ offset: i * width, animated: true });
    setIndex(i);
  };

  const next = () => (isLast ? onDone() : goTo(index + 1));

  // Bouton retour d'Android : revenir à l'image précédente
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (index > 0) {
        goTo(index - 1);
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [index, width]);

  const renderSlide = ({ item }) => (
    <View style={[styles.slide, { width, height: listHeight || undefined }]}>
      <View style={styles.artBox}>
        <SvgXml xml={item.art} width={artWidth} height={artWidth * ART_RATIO} />
      </View>
      <View style={styles.textBox}>
        <Text style={styles.eyebrow}>{item.eyebrow}</Text>
        <Text style={styles.title}>{item.title}</Text>
        <Text style={styles.text}>{item.text}</Text>
      </View>
    </View>
  );

  return (
    <View style={styles.screen}>
      <StatusBar barStyle="dark-content" backgroundColor={colors.white} />

      <View style={styles.topBar}>
        <View style={styles.brand}>
          <Image source={require('../../assets/logo.png')} style={styles.brandLogo} resizeMode="contain" />
          <Text style={styles.brandName}>ANGGELOS</Text>
        </View>
        {!isLast && (
          <TouchableOpacity onPress={onDone} hitSlop={12} style={styles.skipBtn}>
            <Text style={styles.skipText}>Passer</Text>
          </TouchableOpacity>
        )}
      </View>

      <Animated.FlatList
        ref={listRef}
        style={styles.list}
        onLayout={(e) => setListHeight(e.nativeEvent.layout.height)}
        data={SLIDES}
        keyExtractor={(s) => s.key}
        renderItem={renderSlide}
        horizontal
        pagingEnabled
        bounces={false}
        showsHorizontalScrollIndicator={false}
        getItemLayout={(_, i) => ({ length: width, offset: width * i, index: i })}
        onScroll={Animated.event([{ nativeEvent: { contentOffset: { x: scrollX } } }], {
          useNativeDriver: false,
        })}
        scrollEventThrottle={16}
        onMomentumScrollEnd={(e) => setIndex(Math.round(e.nativeEvent.contentOffset.x / width))}
      />

      <View style={styles.footer}>
        <View style={styles.dots}>
          {SLIDES.map((s, i) => {
            const range = [(i - 1) * width, i * width, (i + 1) * width];
            return (
              <Animated.View
                key={s.key}
                style={[
                  styles.dot,
                  {
                    width: scrollX.interpolate({ inputRange: range, outputRange: [8, 26, 8], extrapolate: 'clamp' }),
                    opacity: scrollX.interpolate({ inputRange: range, outputRange: [0.25, 1, 0.25], extrapolate: 'clamp' }),
                  },
                ]}
              />
            );
          })}
        </View>

        <TouchableOpacity style={styles.nextBtn} onPress={next} activeOpacity={0.85}>
          <Text style={styles.nextText}>{isLast ? 'Commencer' : 'Suivant'}</Text>
          <Icon name="arrow-right" size={14} color={colors.white} />
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.white,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 14,
    paddingBottom: 4,
  },
  brand: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  brandLogo: {
    width: 30,
    height: 30,
  },
  brandName: {
    color: colors.primary,
    fontSize: 15,
    fontWeight: '900',
    letterSpacing: 1.5,
  },
  skipBtn: {
    paddingVertical: 6,
    paddingHorizontal: 14,
    borderRadius: 20,
    backgroundColor: colors.bg,
  },
  skipText: {
    color: colors.textMuted,
    fontSize: 13,
    fontWeight: '700',
  },
  list: {
    flex: 1,
  },
  slide: {
    paddingHorizontal: 24,
  },
  artBox: {
    flex: 1.15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  textBox: {
    flex: 1,
    paddingTop: 8,
  },
  eyebrow: {
    color: colors.primary,
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 0.6,
    textTransform: 'uppercase',
    marginBottom: 10,
  },
  title: {
    color: colors.text,
    fontSize: 27,
    lineHeight: 34,
    fontWeight: '800',
    marginBottom: 12,
  },
  text: {
    color: colors.textMuted,
    fontSize: 15,
    lineHeight: 23,
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 24,
    paddingTop: 8,
    paddingBottom: 28,
  },
  dots: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  dot: {
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.primary,
  },
  nextBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: colors.primary,
    paddingVertical: 15,
    paddingHorizontal: 26,
    borderRadius: 16,
    shadowColor: colors.primary,
    shadowOpacity: 0.3,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 4,
  },
  nextText: {
    color: colors.white,
    fontSize: 15,
    fontWeight: '800',
  },
});
