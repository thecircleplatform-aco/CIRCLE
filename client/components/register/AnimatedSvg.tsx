import React from 'react';
import { View, StyleSheet } from 'react-native';
import Svg, { Circle, G, Line, Path, Defs, LinearGradient, Stop, Rect } from 'react-native-svg';

type AnimationType = 'gender' | 'age' | 'name' | 'country' | 'language' | 'location' | 'email' | 'password';

type Props = {
  type: AnimationType;
  size?: number;
};

export function AnimatedSvg({ type, size = 100 }: Props) {
  const styles = makeStyles(size);

  switch (type) {
    case 'gender':
      return <GenderAnimation size={size} />;
    case 'age':
      return <AgeAnimation size={size} />;
    case 'name':
      return <NameAnimation size={size} />;
    case 'country':
      return <CountryAnimation size={size} />;
    case 'language':
      return <LanguageAnimation size={size} />;
    case 'location':
      return <LocationAnimation size={size} />;
    case 'email':
      return <EmailAnimation size={size} />;
    case 'password':
      return <PasswordAnimation size={size} />;
    default:
      return <DefaultAnimation size={size} />;
  }
}

function GenderAnimation({ size }: { size: number }) {
  return (
    <View style={StyleSheet.absoluteFill}>
      <Svg width={size} height={size} viewBox="0 0 100 100">
        <Defs>
          <LinearGradient id="maleGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <Stop offset="0%" stopColor="#3B82F6" stopOpacity="0.8" />
            <Stop offset="100%" stopColor="#1D4ED8" stopOpacity="0.8" />
          </LinearGradient>
          <LinearGradient id="femaleGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <Stop offset="0%" stopColor="#EC4899" stopOpacity="0.8" />
            <Stop offset="100%" stopColor="#BE185D" stopOpacity="0.8" />
          </LinearGradient>
        </Defs>
        <Circle cx="30" cy="35" r="15" fill="url(#maleGrad)" />
        <Line x1="30" y1="50" x2="30" y2="80" stroke="#3B82F6" strokeWidth="3" strokeLinecap="round" />
        <Line x1="15" y1="60" x2="45" y2="60" stroke="#3B82F6" strokeWidth="3" strokeLinecap="round" />
        <Circle cx="70" cy="35" r="15" fill="url(#femaleGrad)" />
        <Line x1="70" y1="50" x2="70" y2="80" stroke="#EC4899" strokeWidth="3" strokeLinecap="round" />
        <Line x1="55" y1="60" x2="85" y2="60" stroke="#EC4899" strokeWidth="3" strokeLinecap="round" />
      </Svg>
    </View>
  );
}

function AgeAnimation({ size }: { size: number }) {
  return (
    <View style={StyleSheet.absoluteFill}>
      <Svg width={size} height={size} viewBox="0 0 100 100">
        <Circle cx="50" cy="50" r="40" stroke="#8B5CF6" strokeWidth="2" fill="none" opacity="0.3" />
        <Circle cx="50" cy="50" r="30" stroke="#8B5CF6" strokeWidth="2" fill="none" opacity="0.5" />
        <Circle cx="50" cy="50" r="20" stroke="#8B5CF6" strokeWidth="3" fill="none" />
        <Circle cx="50" cy="50" r="8" fill="#8B5CF6" />
      </Svg>
    </View>
  );
}

function NameAnimation({ size }: { size: number }) {
  return (
    <View style={StyleSheet.absoluteFill}>
      <Svg width={size} height={size} viewBox="0 0 100 100">
        <Defs>
          <LinearGradient id="nameGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <Stop offset="0%" stopColor="#F59E0B" stopOpacity="0.8" />
            <Stop offset="100%" stopColor="#D97706" stopOpacity="0.8" />
          </LinearGradient>
        </Defs>
        <Circle cx="35" cy="35" r="15" fill="url(#nameGrad)" />
        <Path d="M35 50 Q35 70 20 85" stroke="#F59E0B" strokeWidth="3" fill="none" strokeLinecap="round" />
        <Path d="M35 50 Q35 70 50 85" stroke="#F59E0B" strokeWidth="3" fill="none" strokeLinecap="round" />
        <Circle cx="65" cy="35" r="15" fill="url(#nameGrad)" />
        <Path d="M65 50 Q65 70 50 85" stroke="#F59E0B" strokeWidth="3" fill="none" strokeLinecap="round" />
        <Path d="M65 50 Q65 70 80 85" stroke="#F59E0B" strokeWidth="3" fill="none" strokeLinecap="round" />
      </Svg>
    </View>
  );
}

function CountryAnimation({ size }: { size: number }) {
  return (
    <View style={StyleSheet.absoluteFill}>
      <Svg width={size} height={size} viewBox="0 0 100 100">
        <Circle cx="50" cy="50" r="35" stroke="#10B981" strokeWidth="2" fill="none" />
        <Path d="M50 15 L50 85" stroke="#10B981" strokeWidth="2" />
        <Path d="M15 50 L85 50" stroke="#10B981" strokeWidth="2" />
        <Path d="M25 25 L75 75" stroke="#10B981" strokeWidth="2" />
        <Path d="M75 25 L25 75" stroke="#10B981" strokeWidth="2" />
        <Circle cx="50" cy="50" r="8" fill="#10B981" />
      </Svg>
    </View>
  );
}

function LanguageAnimation({ size }: { size: number }) {
  return (
    <View style={StyleSheet.absoluteFill}>
      <Svg width={size} height={size} viewBox="0 0 100 100">
        <Defs>
          <LinearGradient id="langGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <Stop offset="0%" stopColor="#EF4444" stopOpacity="0.8" />
            <Stop offset="100%" stopColor="#B91C1C" stopOpacity="0.8" />
          </LinearGradient>
        </Defs>
        <G transform="translate(20, 20)">
          <Rect width="25" height="35" rx="3" fill="url(#langGrad)" opacity="0.7" />
          <Line x1="5" y1="10" x2="20" y2="10" stroke="white" strokeWidth="2" />
          <Line x1="5" y1="18" x2="20" y2="18" stroke="white" strokeWidth="2" />
          <Line x1="5" y1="26" x2="15" y2="26" stroke="white" strokeWidth="2" />
        </G>
        <G transform="translate(55, 30)">
          <Rect width="25" height="35" rx="3" fill="url(#langGrad)" opacity="0.9" />
          <Line x1="5" y1="10" x2="20" y2="10" stroke="white" strokeWidth="2" />
          <Line x1="5" y1="18" x2="20" y2="18" stroke="white" strokeWidth="2" />
          <Line x1="5" y1="26" x2="15" y2="26" stroke="white" strokeWidth="2" />
        </G>
      </Svg>
    </View>
  );
}

function LocationAnimation({ size }: { size: number }) {
  return (
    <View style={StyleSheet.absoluteFill}>
      <Svg width={size} height={size} viewBox="0 0 100 100">
        <Path d="M50 85 L50 25" stroke="#F97316" strokeWidth="3" strokeLinecap="round" />
        <Path d="M35 70 Q50 55 65 70" stroke="#F97316" strokeWidth="3" fill="none" strokeLinecap="round" />
        <Circle cx="50" cy="25" r="12" fill="#F97316" />
        <Circle cx="50" cy="25" r="6" fill="white" />
      </Svg>
    </View>
  );
}

function EmailAnimation({ size }: { size: number }) {
  return (
    <View style={StyleSheet.absoluteFill}>
      <Svg width={size} height={size} viewBox="0 0 100 100">
        <Defs>
          <LinearGradient id="emailGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <Stop offset="0%" stopColor="#6366F1" stopOpacity="0.8" />
            <Stop offset="100%" stopColor="#4338CA" stopOpacity="0.8" />
          </LinearGradient>
        </Defs>
        <Rect x="15" y="30" width="70" height="45" rx="5" fill="url(#emailGrad)" />
        <Path d="M15 30 L50 55 L85 30" stroke="white" strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      </Svg>
    </View>
  );
}

function PasswordAnimation({ size }: { size: number }) {
  return (
    <View style={StyleSheet.absoluteFill}>
      <Svg width={size} height={size} viewBox="0 0 100 100">
        <Defs>
          <LinearGradient id="lockGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <Stop offset="0%" stopColor="#059669" stopOpacity="0.8" />
            <Stop offset="100%" stopColor="#047857" stopOpacity="0.8" />
          </LinearGradient>
        </Defs>
        <Path d="M30 45 L30 35 Q30 20 50 20 Q70 20 70 35 L70 45" stroke="#059669" strokeWidth="4" fill="none" strokeLinecap="round" />
        <Rect x="20" y="45" width="60" height="40" rx="5" fill="url(#lockGrad)" />
        <Circle cx="50" cy="65" r="8" fill="white" />
        <Line x1="50" y1="73" x2="50" y2="80" stroke="white" strokeWidth="3" strokeLinecap="round" />
      </Svg>
    </View>
  );
}

function DefaultAnimation({ size }: { size: number }) {
  return (
    <View style={StyleSheet.absoluteFill}>
      <Svg width={size} height={size} viewBox="0 0 100 100">
        <Circle cx="50" cy="50" r="40" stroke="#6B7280" strokeWidth="2" fill="none" opacity="0.5" />
        <Circle cx="50" cy="50" r="25" stroke="#6B7280" strokeWidth="2" fill="none" opacity="0.7" />
        <Circle cx="50" cy="50" r="10" fill="#6B7280" opacity="0.9" />
      </Svg>
    </View>
  );
}

function makeStyles(size: number) {
  return StyleSheet.create({
    container: {
      width: size,
      height: size,
    },
  });
}