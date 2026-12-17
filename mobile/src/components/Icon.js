import React from 'react';
import { FontAwesome5 } from '@expo/vector-icons';
import { colors } from '../theme';

/**
 * Icône Font Awesome 5 (style plein par défaut, comme sur le site web).
 * Noms : https://fontawesome.com/v5/search?m=free
 */
export default function Icon({ name, size = 16, color = colors.text, regular = false, brand = false, style }) {
  return (
    <FontAwesome5
      name={name}
      size={size}
      color={color}
      solid={!regular && !brand}
      brand={brand}
      style={style}
    />
  );
}
