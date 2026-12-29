import React, { useState, useEffect, useRef } from 'react';
import * as Speech from 'expo-speech';
import { LinearGradient } from 'expo-linear-gradient';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';

import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  FlatList,
  StyleSheet,
  StatusBar,
  KeyboardAvoidingView,
  Animated,
  Image,
} from 'react-native';

// নিরাপদে মডিউল লোড
let ExpoSpeechRecognitionModule = null;
let useSpeechRecognitionEvent = () => {};

try {
  const SpeechRecognition = require('expo-speech-recognition');
  ExpoSpeechRecognitionModule = SpeechRecognition.ExpoSpeechRecognitionModule;
  useSpeechRecognitionEvent = SpeechRecognition.useSpeechRecognitionEvent;
} catch (e) {
  console.log('Speech Recognition native module not available in Expo Go.');
}

// ছবির লিংকসমূহ
const BOY_IMAGE = 'https://i.ibb.co.com/prs46Q33/FB-IMG-1708425080565.jpg';
const GIRL_IMAGE = 'https://i.ibb.co.com/1GcqDwsF/images.jpg';

// ভয়েস cache (component-এর বাইরে, যাতে বারবার রিসেট না হয়)
let cachedMaleVoiceId = null;
let voiceCacheLoaded = false;

// ফোনের ভয়েস লোড করে পুরুষ ভয়েস খুঁজে বের করার ফাংশন
const loadMaleVoice = async () => {
  if (voiceCacheLoaded) return cachedMaleVoiceId;

  try {
    const voices = await Speech.getAvailableVoicesAsync();
    // ভয়েস তালিকা খালি হলে পরের বার আবার চেষ্টা হবে
    voiceCacheLoaded = voices.length > 0;

    // বাংলা ভয়েস খোঁজা (প্রথমে Bangladesh, তারপর India)
    let bnMale = voices.find(
      (v) =>
        v.language === 'bn-BD' &&
        (v.name?.toLowerCase().includes('male') ||
          v.identifier?.toLowerCase().includes('male') ||
          v.name?.toLowerCase().includes('man'))
    );

    if (!bnMale) {
      bnMale = voices.find((v) => v.language === 'bn-BD');
    }

    if (!bnMale) {
      bnMale = voices.find(
        (v) =>
          (v.language === 'bn-IN' || v.language === 'en-US') &&
          (v.name?.toLowerCase().includes('male') ||
            v.identifier?.toLowerCase().includes('male'))
      );
    }

    if (!bnMale) {
      bnMale = voices.find((v) => v.language === 'en-US');
    }

    cachedMaleVoiceId = bnMale?.identifier || null;
    return cachedMaleVoiceId;
  } catch (error) {
    console.log('Voice load error:', error);
    return null;
  }
};

// মূল speak ফাংশন
const speak = async (text) => {
  if (!text || text.trim() === '') return;

  Speech.stop();

  const maleVoiceId = await loadMaleVoice();

  // দীর্ঘ লেখাকে ছোট অংশে ভাগ করা (কোনো অংশ বাদ যাবে না)
  const chunks = text.match(/[\s\S]{1,150}(\s|$)|[\s\S]{1,150}/g) || [text];

  chunks.forEach((chunk) => {
    Speech.speak(chunk.trim(), {
      language: 'bn-BD',
      pitch: 0.75,
      rate: 0.9,
      ...(maleVoiceId ? { voice: maleVoiceId } : {}),
      onError: (err) => {
        console.log('Speech error:', err);
      },
    });
  });
};

export default function App() {
  const [message, setMessage] = useState('');
  const [isListening, setIsListening] = useState(false);

  const [messages, setMessages] = useState([
    {
      id: '1',
      text: 'আসসালামু আলাইকুম! আমি Asif Hosen (Rana) -এর পারসোনাল AI। কীভাবে সাহায্য করতে পারি?',
      sender: 'ai',
    },
  ]);

  const pulseAnim = useRef(new Animated.Value(1)).current;
  const listRef = useRef(null);

  const scrollToBottom = () => {
    listRef.current?.scrollToEnd({ animated: true });
  };

  // Pulse animation for mic button
  useEffect(() => {
    if (!isListening) {
      pulseAnim.setValue(1);
      return;
    }

    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, {
          toValue: 1.2,
          duration: 600,
          useNativeDriver: true,
        }),
        Animated.timing(pulseAnim, {
          toValue: 1,
          duration: 600,
          useNativeDriver: true,
        }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [isListening]);

  // Send Message
  const sendMessage = async (textToSend = message) => {
    if (textToSend.trim() === '') return;

    const userMessage = textToSend.trim();
    const newMessage = {
      id: Date.now().toString(),
      text: userMessage,
      sender: 'user',
    };

    setMessages((previous) => [...previous, newMessage]);
    setMessage('');

    try {
      const response = await fetch('https://personalai-server.vercel.app/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: userMessage }),
      });

      const data = await response.json();
      if (!response.ok) throw new Error(data.reply || 'Server Error');

      setMessages((previous) => [
        ...previous,
        {
          id: (Date.now() + 1).toString(),
          text: data.reply,
          sender: 'ai',
        },
      ]);

      speak(data.reply).catch((err) => console.log('Speech error:', err));
    } catch (error) {
      console.log('Chat Error:', error);
      setMessages((previous) => [
        ...previous,
        {
          id: (Date.now() + 2).toString(),
          text: 'Server-এর সঙ্গে যোগাযোগ করা যাচ্ছে না।',
          sender: 'ai',
        },
      ]);
    }
  };

  // Microphone
  const handleMicPress = async () => {
    if (!ExpoSpeechRecognitionModule) {
      console.log('Speech Recognition is not supported in Expo Go.');
      return;
    }

    if (isListening) {
      ExpoSpeechRecognitionModule.stop();
      return;
    }

    try {
      Speech.stop();
      const permission =
        await ExpoSpeechRecognitionModule.requestPermissionsAsync();
      if (!permission.granted) return;

      ExpoSpeechRecognitionModule.start({
        lang: 'bn-BD',
        interimResults: true,
        continuous: false,
      });
    } catch (error) {
      console.log('Microphone Error:', error);
    }
  };

  useSpeechRecognitionEvent('start', () => setIsListening(true));
  useSpeechRecognitionEvent('end', () => setIsListening(false));
  useSpeechRecognitionEvent('result', (event) => {
    const recognizedText = event.results[0]?.transcript;
    if (recognizedText && event.isFinal) {
      sendMessage(recognizedText);
    }
  });
  useSpeechRecognitionEvent('error', (event) => {
    console.log('Speech Error:', event.error, event.message);
    setIsListening(false);
  });

  // Render Message
  const renderMessage = ({ item }) => {
    const isUser = item.sender === 'user';

    return (
      <View
        style={[styles.messageRow, isUser ? styles.userRow : styles.aiRow]}
      >
        {!isUser && (
          <View style={styles.aiAvatar}>
            <Image source={{ uri: BOY_IMAGE }} style={styles.avatarImage} />
          </View>
        )}

        <View
          style={[
            styles.messageBubble,
            isUser ? styles.userBubble : styles.aiBubble,
          ]}
        >
          <Text style={styles.messageText}>{item.text}</Text>

          {!isUser && (
            <TouchableOpacity
              onPress={() => speak(item.text)}
              style={styles.replayButton}
            >
              <Text style={styles.replayText}>🔊 আবার শুনুন</Text>
            </TouchableOpacity>
          )}
        </View>

        {isUser && (
          <View style={styles.userAvatar}>
            <Image source={{ uri: GIRL_IMAGE }} style={styles.avatarImage} />
          </View>
        )}
      </View>
    );
  };

  return (
    <SafeAreaProvider>
      <LinearGradient
        colors={['#0B3D2E', '#07261c', '#0B3D2E']}
        style={styles.gradientContainer}
      >
        <SafeAreaView style={styles.safeArea} edges={['bottom']}>
          <KeyboardAvoidingView style={styles.container} behavior="padding">
            <StatusBar barStyle="light-content" backgroundColor="#0B3D2E" />

            {/* Header */}
            <View style={styles.header}>
              <View style={styles.logo}>
                <Image source={{ uri: BOY_IMAGE }} style={styles.avatarImage} />
              </View>
              <View>
                <Text style={styles.title}>Asif Hosen (Rana)</Text>
                <Text style={styles.status}>● Raipur</Text>
              </View>
            </View>

            {/* Chat */}
            <FlatList
              ref={listRef}
              style={styles.chatList}
              data={messages}
              renderItem={renderMessage}
              keyExtractor={(item) => item.id}
              contentContainerStyle={styles.chatArea}
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              onContentSizeChange={scrollToBottom}
              onLayout={scrollToBottom}
            />

            {/* Input Area */}
            <View style={styles.inputArea}>
              <TouchableOpacity
                style={styles.micButtonWrapper}
                onPress={handleMicPress}
                activeOpacity={0.8}
              >
                <Animated.View
                  style={[
                    styles.micButton,
                    isListening && styles.micActive,
                    { transform: [{ scale: pulseAnim }] },
                  ]}
                >
                  <Text style={styles.micText}>
                    {isListening ? '🧬' : '🎤'}
                  </Text>
                </Animated.View>
              </TouchableOpacity>

              <TextInput
                style={styles.input}
                placeholder="মেসেজ লিখুন..."
                placeholderTextColor="rgba(254,243,199,0.5)"
                value={message}
                onChangeText={setMessage}
                onSubmitEditing={() => sendMessage()}
              />

              <TouchableOpacity
                style={styles.sendButton}
                onPress={() => sendMessage()}
              >
                <Text style={styles.sendText}>➤</Text>
              </TouchableOpacity>
            </View>
          </KeyboardAvoidingView>
        </SafeAreaView>
      </LinearGradient>
    </SafeAreaProvider>
  );
}

// Styles
const styles = StyleSheet.create({
  gradientContainer: {
    flex: 1,
  },
  safeArea: {
    flex: 1,
  },
  container: {
    flex: 1,
    paddingTop: 10,
  },
  chatList: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingTop: 35,
    paddingBottom: 15,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(251, 191, 36, 0.3)',
  },
  logo: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: '#fff',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
    borderWidth: 2,
    borderColor: '#FBBF24',
    shadowColor: '#FBBF24',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.7,
    shadowRadius: 10,
    elevation: 8,
    overflow: 'hidden',
  },
  title: {
    color: '#FEF3C7',
    fontSize: 19,
    fontWeight: 'bold',
  },
  status: {
    color: '#FBBF24',
    fontSize: 12,
    marginTop: 3,
  },
  chatArea: {
    padding: 16,
    paddingBottom: 25,
  },
  messageRow: {
    marginVertical: 8,
    flexDirection: 'row',
    alignItems: 'flex-end',
  },
  userRow: {
    justifyContent: 'flex-end',
  },
  aiRow: {
    justifyContent: 'flex-start',
  },
  aiAvatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#fff',
    borderWidth: 1.5,
    borderColor: '#FBBF24',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 8,
    overflow: 'hidden',
    shadowColor: '#FBBF24',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.5,
    shadowRadius: 8,
    elevation: 5,
  },
  userAvatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#fff',
    borderWidth: 1.5,
    borderColor: '#7DD3FC',
    justifyContent: 'center',
    alignItems: 'center',
    marginLeft: 8,
    overflow: 'hidden',
    shadowColor: '#7DD3FC',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.5,
    shadowRadius: 8,
    elevation: 5,
  },
  avatarImage: {
    width: '100%',
    height: '100%',
    resizeMode: 'cover',
  },
  messageBubble: {
    maxWidth: '75%',
    padding: 14,
    borderRadius: 18,
  },
  userBubble: {
    backgroundColor: '#14532D',
    borderWidth: 1,
    borderColor: '#4ADE80',
    borderBottomRightRadius: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.25,
    shadowRadius: 4,
    elevation: 4,
  },
  aiBubble: {
    backgroundColor: 'rgba(251, 191, 36, 0.12)',
    borderWidth: 1,
    borderColor: '#FBBF24',
    borderBottomLeftRadius: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.25,
    shadowRadius: 4,
    elevation: 4,
  },
  messageText: {
    color: '#FEF3C7',
    fontSize: 15,
    lineHeight: 23,
  },
  replayButton: {
    marginTop: 10,
  },
  replayText: {
    color: '#FBBF24',
    fontSize: 13,
    fontWeight: '600',
  },
  inputArea: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderTopWidth: 1,
    borderTopColor: 'rgba(251, 191, 36, 0.3)',
    backgroundColor: 'rgba(7, 38, 28, 0.9)',
  },
  micButtonWrapper: {
    marginRight: 8,
  },
  micButton: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: '#0B3D2E',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: '#FBBF24',
    shadowColor: '#FBBF24',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.6,
    shadowRadius: 8,
    elevation: 6,
  },
  micActive: {
    backgroundColor: '#DC2626',
    borderColor: '#FCA5A5',
    shadowColor: '#DC2626',
  },
  micText: {
    fontSize: 22,
  },
  input: {
    flex: 1,
    backgroundColor: 'rgba(251, 191, 36, 0.08)',
    color: '#FEF3C7',
    paddingHorizontal: 18,
    paddingVertical: 13,
    borderRadius: 25,
    fontSize: 15,
    borderWidth: 1,
    borderColor: 'rgba(251, 191, 36, 0.4)',
  },
  sendButton: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: '#14532D',
    justifyContent: 'center',
    alignItems: 'center',
    marginLeft: 10,
    borderWidth: 1,
    borderColor: '#4ADE80',
    shadowColor: '#4ADE80',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.7,
    shadowRadius: 8,
    elevation: 6,
  },
  sendText: {
    color: '#FEF3C7',
    fontSize: 22,
  },
});