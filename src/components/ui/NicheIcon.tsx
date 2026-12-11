import React from 'react';
import {
  Scissors,
  Sparkles,
  Stethoscope,
  Car,
  Dumbbell,
  Camera,
  Briefcase
} from 'lucide-react';
import type { NicheIconName } from '../../lib/businessPresets';

interface NicheIconProps {
  name: NicheIconName;
  size?: number;
  color?: string;
}

export const NicheIcon: React.FC<NicheIconProps> = ({
  name,
  size = 18,
  color = 'currentColor'
}) => {
  switch (name) {
    case 'Scissors':
      return <Scissors size={size} color={color} />;
    case 'Sparkles':
      return <Sparkles size={size} color={color} />;
    case 'Stethoscope':
      return <Stethoscope size={size} color={color} />;
    case 'Car':
      return <Car size={size} color={color} />;
    case 'Dumbbell':
      return <Dumbbell size={size} color={color} />;
    case 'Camera':
      return <Camera size={size} color={color} />;
    case 'Briefcase':
      return <Briefcase size={size} color={color} />;
    default:
      return <Scissors size={size} color={color} />;
  }
};
