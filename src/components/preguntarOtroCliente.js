import { Alert } from 'react-native';

// One question, shared by the two Registrar screens. Resolves true only on the explicit "another customer".
export default function preguntarOtroCliente(detalle) {
  return new Promise((resolve) => {
    Alert.alert('¿Es otro cliente?', detalle || '', [
      { text: 'No registrar', style: 'cancel', onPress: () => resolve(false) },
      { text: 'Es otro cliente', onPress: () => resolve(true) },
    ], { cancelable: false });
  });
}
