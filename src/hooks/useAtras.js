import { useEffect } from 'react';
import { BackHandler } from 'react-native';

// Android's back button. `alVolver` returns true when it handled the press; otherwise the system does its own (leave the App). iPhone has no such button.
export default function useAtras(alVolver) {
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', alVolver);
    return () => sub.remove();
  });   // no list: it always uses the screen of this render
}
