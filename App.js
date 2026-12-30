import React, { useState, useEffect, useRef } from 'react';
import * as Speech from 'expo-speech';
import { LinearGradient } from 'expo-linear-gradient';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  View, Text, TextInput, TouchableOpacity, FlatList, StyleSheet,
  StatusBar, KeyboardAvoidingView, Animated, Image, Alert, Platform
} from 'react-native';

let ExpoSpeechRecognitionModule = null;
let useSpeechRecognitionEvent = () => { };
try {
  const SpeechRecognition = require('expo-speech-recognition');
  ExpoSpeechRecognitionModule = SpeechRecognition.ExpoSpeechRecognitionModule;
  useSpeechRecognitionEvent = SpeechRecognition.useSpeechRecognitionEvent;
} catch (e) {
  console.log('Speech Recognition native module not available:', e?.message);
}

const BOY_IMAGE = 'https://i.ibb.co.com/prs46Q33/FB-IMG-1708425080565.jpg';
const GIRL_IMAGE = 'https://i.ibb.co.com/1GcqDwsF/images.jpg';
const STORAGE_KEY = '@rana_personal_ai_chats_v1';

const welcomeMessage = () => ({
  id: `welcome-${Date.now()}`,
  text: 'আসসালামু আলাইকুম! আমি Asif Hosen (Rana) -এর পারসোনাল AI। কীভাবে সাহায্য করতে পারি?',
  sender: 'ai',
});
const makeChat = () => ({
  id: Date.now().toString(),
  title: 'নতুন চ্যাট',
  messages: [welcomeMessage()],
  updatedAt: Date.now(),
});

let cachedMaleVoiceId = null;
let voiceCacheLoaded = false;
const loadMaleVoice = async () => {
  if (voiceCacheLoaded) return cachedMaleVoiceId;
  try {
    const voices = await Speech.getAvailableVoicesAsync();
    voiceCacheLoaded = voices.length > 0;
    let voice = voices.find(v => v.language === 'bn-BD' &&
      (v.name?.toLowerCase().includes('male') || v.identifier?.toLowerCase().includes('male') ||
        v.name?.toLowerCase().includes('man')));
    if (!voice) voice = voices.find(v => v.language === 'bn-BD');
    if (!voice) voice = voices.find(v => v.language === 'bn-IN' || v.language === 'en-US');
    cachedMaleVoiceId = voice?.identifier || null;
    return cachedMaleVoiceId;
  } catch (error) {
    console.log('Voice load error:', error);
    return null;
  }
};

const cleanTextForSpeech = (text) => {
  return text
    .replace(/\*\*/g, '')
    .replace(/\*/g, '')
    .replace(/#{1,6}\s?/g, '')
    .replace(/_{1,2}/g, '')
    .replace(/~~/g, '')
    .replace(/`{1,3}/g, '')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/^\s*[-+]\s+/gm, '')
    .replace(/^\s*\d+\.\s+/gm, '')
    .trim();
};

const speak = async text => {
  if (!text?.trim()) return;

  const speechText = cleanTextForSpeech(text);

  if (!speechText) return;

  Speech.stop();
  const voice = await loadMaleVoice();

  const chunks =
    speechText.match(/[\s\S]{1,150}(\s|$)|[\s\S]{1,150}/g)
    || [speechText];

  for (const chunk of chunks) {
    await new Promise(resolve => Speech.speak(chunk.trim(), {
      language: 'bn-BD',
      pitch: 0.75,
      rate: 0.9,
      ...(voice ? { voice } : {}),
      onDone: resolve,
      onStopped: resolve,
      onError: resolve,
    }));
  }
};


export default function App() {
  const [message, setMessage] = useState('');
  const [isListening, setIsListening] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [messages, setMessages] = useState([welcomeMessage()]);
  const [chats, setChats] = useState([]);
  const [activeChatId, setActiveChatId] = useState(null);
  const [storageLoaded, setStorageLoaded] = useState(false);
  const pulseAnim = useRef(new Animated.Value(1)).current;
  const listRef = useRef(null);
  const messagesRef = useRef(messages);
  const sendingRef = useRef(false);
  useEffect(() => { messagesRef.current = messages; }, [messages]);

  useEffect(() => {
    (async () => {
      try {
        const saved = await AsyncStorage.getItem(STORAGE_KEY);
        const parsed = saved ? JSON.parse(saved) : [];
        if (Array.isArray(parsed) && parsed.length) {
          const sorted = parsed.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
          setChats(sorted);
          setActiveChatId(sorted[0].id);
          setMessages(sorted[0].messages || [welcomeMessage()]);
        } else {
          const chat = makeChat();
          setChats([chat]);
          setActiveChatId(chat.id);
          setMessages(chat.messages);
        }
      } catch (error) {
        console.log('Chat history load error:', error);
        const chat = makeChat();
        setChats([chat]);
        setActiveChatId(chat.id);
        setMessages(chat.messages);
      } finally {
        setStorageLoaded(true);
      }
    })();
  }, []);

  useEffect(() => {
    if (!storageLoaded || !activeChatId) return;
    const firstUser = messages.find(m => m.sender === 'user');
    const current = {
      id: activeChatId,
      title: firstUser ? firstUser.text.replace(/\s+/g, ' ').slice(0, 32) : 'নতুন চ্যাট',
      messages,
      updatedAt: Date.now(),
    };
    setChats(previous => {
      const next = [current, ...previous.filter(c => c.id !== activeChatId)];
      AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next)).catch(e => console.log('Save error:', e));
      return next;
    });
  }, [messages, activeChatId, storageLoaded]);

  useEffect(() => {
    if (!isListening) { pulseAnim.setValue(1); return; }
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(pulseAnim, { toValue: 1.2, duration: 600, useNativeDriver: true }),
      Animated.timing(pulseAnim, { toValue: 1, duration: 600, useNativeDriver: true }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [isListening, pulseAnim]);

  const scrollToBottom = () => requestAnimationFrame(() => listRef.current?.scrollToEnd({ animated: true }));

  const newChat = () => {
    if (sendingRef.current) return Alert.alert('অপেক্ষা করুন', 'উত্তর আসা পর্যন্ত অপেক্ষা করুন।');
    Speech.stop();
    const chat = makeChat();
    setChats(previous => [chat, ...previous]);
    setActiveChatId(chat.id);
    setMessages(chat.messages);
    setMessage('');
    setIsListening(false);
  };

  const openChat = chat => {
    if (sendingRef.current) return Alert.alert('অপেক্ষা করুন', 'উত্তর আসা পর্যন্ত অপেক্ষা করুন।');
    Speech.stop();
    setActiveChatId(chat.id);
    setMessages(chat.messages || [welcomeMessage()]);
    setMessage('');
  };

  const sendMessage = async (textToSend = message) => {
    const userMessage = (textToSend || '').trim();
    if (!userMessage || sendingRef.current) return;
    const userItem = { id: `${Date.now()}-user`, text: userMessage, sender: 'user' };
    const nextMessages = [...messagesRef.current, userItem];
    messagesRef.current = nextMessages;
    setMessages(nextMessages);
    setMessage('');
    setIsSending(true);
    sendingRef.current = true;
    try {
      const history = nextMessages
        .filter(item => !String(item.id).startsWith('welcome-'))
        .map(item => ({
          role: item.sender === 'user' ? 'user' : 'model',
          text: item.text,
        }));
      const response = await fetch('https://personalai-server.vercel.app/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: userMessage, history }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.reply || data.error || 'Server Error');
      const reply = data.reply || 'দুঃখিত, কোনো উত্তর পাওয়া যায়নি।';
      const aiItem = { id: `${Date.now()}-ai`, text: reply, sender: 'ai' };
      setMessages(previous => {
        const next = [...previous, aiItem];
        messagesRef.current = next;
        return next;
      });
      speak(reply).catch(error => console.log('Speech error:', error));
    } catch (error) {
      console.log('Chat Error:', error);
      const errorItem = {
        id: `${Date.now()}-error`,
        text: 'Server-এর সঙ্গে যোগাযোগ করা যাচ্ছে না। অনুগ্রহ করে আবার চেষ্টা করুন।',
        sender: 'ai',
      };
      setMessages(previous => {
        const next = [...previous, errorItem];
        messagesRef.current = next;
        return next;
      });
    } finally {
      setIsSending(false);
      sendingRef.current = false;
    }
  };

  const handleMicPress = async () => {
    if (!ExpoSpeechRecognitionModule) {
      Alert.alert('Voice unavailable', 'এই ডিভাইসে Speech Recognition পাওয়া যাচ্ছে না।');
      return;
    }
    if (isListening) { ExpoSpeechRecognitionModule.stop(); return; }
    try {
      Speech.stop();
      const permission = await ExpoSpeechRecognitionModule.requestPermissionsAsync();
      if (!permission.granted) return;
      ExpoSpeechRecognitionModule.start({ lang: 'bn-BD', interimResults: true, continuous: false });
    } catch (error) { console.log('Microphone Error:', error); }
  };

  useSpeechRecognitionEvent('start', () => setIsListening(true));
  useSpeechRecognitionEvent('end', () => setIsListening(false));
  useSpeechRecognitionEvent('result', event => {
    const recognizedText = event.results?.[0]?.transcript;
    if (recognizedText && event.isFinal) sendMessage(recognizedText);
  });
  useSpeechRecognitionEvent('error', event => {
    console.log('Speech Error:', event.error, event.message);
    setIsListening(false);
  });

  const renderMessage = ({ item }) => {
    const isUser = item.sender === 'user';
    return (
      <View style={[styles.messageRow, isUser ? styles.userRow : styles.aiRow]}>
        {!isUser && <View style={styles.aiAvatar}><Image source={{ uri: BOY_IMAGE }} style={styles.avatarImage} /></View>}
        <View style={[styles.messageBubble, isUser ? styles.userBubble : styles.aiBubble]}>
          <Text style={styles.messageText}>{item.text}</Text>
          {!isUser && <TouchableOpacity onPress={() => speak(item.text)} style={styles.replayButton}>
            <Text style={styles.replayText}>🔊 আবার শুনুন</Text>
          </TouchableOpacity>}
        </View>
        {isUser && <View style={styles.userAvatar}><Image source={{ uri: GIRL_IMAGE }} style={styles.avatarImage} /></View>}
      </View>
    );
  };

  const renderChatItem = ({ item }) => {
    const preview = item.messages?.filter(m => m.sender === 'user').slice(-1)[0]?.text;
    return (
      <TouchableOpacity onPress={() => openChat(item)}
        style={[styles.historyItem, item.id === activeChatId && styles.historyItemActive]}>
        <Text numberOfLines={1} style={styles.historyTitle}>{item.title || 'নতুন চ্যাট'}</Text>
        {!!preview && <Text numberOfLines={1} style={styles.historyPreview}>{preview}</Text>}
      </TouchableOpacity>
    );
  };

  return (
    <SafeAreaProvider>
      <LinearGradient colors={['#0B3D2E', '#07261c', '#0B3D2E']} style={styles.gradientContainer}>
        <SafeAreaView style={styles.safeArea} edges={['bottom']}>
          <KeyboardAvoidingView style={styles.container} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
            <StatusBar barStyle="light-content" backgroundColor="#0B3D2E" />
            <View style={styles.header}>
              <View style={styles.logo}><Image source={{ uri: BOY_IMAGE }} style={styles.avatarImage} /></View>
              <View style={styles.headerText}>
                <Text style={styles.title}>Asif Hosen (Rana)</Text>
                <Text style={styles.status}>● Raipur</Text>
              </View>

            </View>

            {chats.length > 1 && <View style={styles.historySection}>
              <FlatList horizontal data={chats} renderItem={renderChatItem}
                keyExtractor={item => item.id} showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.historyList} />
            </View>}

            <FlatList ref={listRef} style={styles.chatList} data={messages}
              renderItem={renderMessage} keyExtractor={item => item.id}
              contentContainerStyle={styles.chatArea} showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled" onContentSizeChange={scrollToBottom}
              onLayout={scrollToBottom} />
            {isSending && <Text style={styles.typingText}>AI উত্তর তৈরি করছে...</Text>}
            <TouchableOpacity style={styles.newChatButton} onPress={newChat} activeOpacity={0.8}>
              <Text style={styles.newChatText}>＋ New Chat</Text>
            </TouchableOpacity>
            
            <View style={styles.inputArea}>
              <TouchableOpacity style={styles.micButtonWrapper} onPress={handleMicPress} activeOpacity={0.8}>
                <Animated.View style={[styles.micButton, isListening && styles.micActive,
                { transform: [{ scale: pulseAnim }] }]}>
                  <Text style={styles.micText}>{isListening ? '🧬' : '🧠'}</Text>
                </Animated.View>
              </TouchableOpacity>
              <TextInput style={styles.input} placeholder="মেসেজ লিখুন..."
                placeholderTextColor="rgba(254,243,199,0.5)" value={message}
                onChangeText={setMessage} onSubmitEditing={() => sendMessage()}
                editable={!isSending} returnKeyType="send" />
              <TouchableOpacity style={[styles.sendButton, isSending && { opacity: 0.5 }]}
                onPress={() => sendMessage()} disabled={isSending}>
                <Text style={styles.sendText}>➤</Text>
              </TouchableOpacity>
            </View>
          </KeyboardAvoidingView>
        </SafeAreaView>
      </LinearGradient>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  gradientContainer: { flex: 1 },
  safeArea: { flex: 1 },
  container: { flex: 1, paddingTop: 10 },
  chatList: { flex: 1 },
  header: {
    flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20,
    paddingTop: 25, paddingBottom: 8, borderBottomWidth: 1,
    borderBottomColor: 'rgba(251, 191, 36, 0.3)',
  },
  logo: {
    width: 52, height: 52, borderRadius: 26, backgroundColor: '#fff',
    justifyContent: 'center', alignItems: 'center', marginRight: 12,
    borderWidth: 2, borderColor: '#FBBF24', shadowColor: '#FBBF24',
    shadowOffset: { width: 0, height: 0 }, shadowOpacity: 0.7,
    shadowRadius: 10, elevation: 8, overflow: 'hidden',
  },
  title: { color: '#FEF3C7', fontSize: 19, fontWeight: 'bold' },
  status: { color: '#FBBF24', fontSize: 12, marginTop: 3 },
  chatArea: { padding: 16, paddingBottom: 25 },
  messageRow: { marginVertical: 8, flexDirection: 'row', alignItems: 'flex-end' },
  userRow: { justifyContent: 'flex-end' },
  aiRow: { justifyContent: 'flex-start' },
  aiAvatar: {
    width: 36, height: 36, borderRadius: 18, backgroundColor: '#fff',
    borderWidth: 1.5, borderColor: '#FBBF24', justifyContent: 'center',
    alignItems: 'center', marginRight: 8, overflow: 'hidden',
    shadowColor: '#FBBF24', shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.5, shadowRadius: 8, elevation: 5,
  },
  userAvatar: {
    width: 36, height: 36, borderRadius: 18, backgroundColor: '#fff',
    borderWidth: 1.5, borderColor: '#7DD3FC', justifyContent: 'center',
    alignItems: 'center', marginLeft: 8, overflow: 'hidden',
    shadowColor: '#7DD3FC', shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.5, shadowRadius: 8, elevation: 5,
  },
  avatarImage: { width: '100%', height: '100%', resizeMode: 'cover' },
  messageBubble: { maxWidth: '75%', padding: 14, borderRadius: 18 },
  userBubble: {
    backgroundColor: '#14532D', borderWidth: 1, borderColor: '#4ADE80',
    borderBottomRightRadius: 4, shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 }, shadowOpacity: 0.25,
    shadowRadius: 4, elevation: 4,
  },
  aiBubble: {
    backgroundColor: 'rgba(251, 191, 36, 0.12)', borderWidth: 1,
    borderColor: '#FBBF24', borderBottomLeftRadius: 4, shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 }, shadowOpacity: 0.25,
    shadowRadius: 4, elevation: 4,
  },
  messageText: { color: '#FEF3C7', fontSize: 15, lineHeight: 23 },
  replayButton: { marginTop: 10 },
  replayText: { color: '#FBBF24', fontSize: 13, fontWeight: '600' },
  inputArea: {
    flexDirection: 'row', alignItems: 'center', padding: 12,
    borderTopWidth: 1, borderTopColor: 'rgba(251, 191, 36, 0.3)',
    backgroundColor: 'rgba(7, 38, 28, 0.9)',
  },
  micButtonWrapper: { marginRight: 8 },
  micButton: {
    width: 50, height: 50, borderRadius: 25, backgroundColor: '#0B3D2E',
    justifyContent: 'center', alignItems: 'center', borderWidth: 1.5,
    borderColor: '#FBBF24', shadowColor: '#FBBF24',
    shadowOffset: { width: 0, height: 0 }, shadowOpacity: 0.6,
    shadowRadius: 8, elevation: 6,
  },
  micActive: { backgroundColor: '#DC2626', borderColor: '#FCA5A5', shadowColor: '#DC2626' },
  micText: { fontSize: 22 },
  input: {
    flex: 1, backgroundColor: 'rgba(251, 191, 36, 0.08)', color: '#FEF3C7',
    paddingHorizontal: 18, paddingVertical: 13, borderRadius: 25,
    fontSize: 15, borderWidth: 1, borderColor: 'rgba(251, 191, 36, 0.4)',
  },
  sendButton: {
    width: 50, height: 50, borderRadius: 25, backgroundColor: '#14532D',
    justifyContent: 'center', alignItems: 'center', marginLeft: 10,
    borderWidth: 1, borderColor: '#4ADE80', shadowColor: '#4ADE80',
    shadowOffset: { width: 0, height: 0 }, shadowOpacity: 0.7,
    shadowRadius: 8, elevation: 6,
  },
  sendText: { color: '#FEF3C7', fontSize: 22 },
  headerText: { flex: 1, minWidth: 0 },
  newChatButton: {
  alignSelf: 'flex-end',
  paddingHorizontal: 14,
  paddingVertical: 9,
  borderRadius: 20,
  backgroundColor: '#14532D',
  borderWidth: 1,
  borderColor: '#4ADE80',
  marginRight: 12,
  marginBottom: 8,
},
  newChatText: { color: '#FEF3C7', fontSize: 12, fontWeight: 'bold' },
  historySection: { paddingTop: 3, paddingBottom: 2 },
  historyList: { paddingHorizontal: 4 },
  historyItem: {
    maxWidth: 110, minWidth: 30, paddingHorizontal: 11, paddingVertical: 3,
    marginHorizontal: 4, borderRadius: 12, borderWidth: 1,
    borderColor: 'rgba(251,191,36,0.35)', backgroundColor: 'rgba(251,191,36,0.08)',
  },
  historyItemActive: { backgroundColor: 'rgba(74,222,128,0.18)', borderColor: '#4ADE80' },
  historyTitle: { color: '#FEF3C7', fontSize: 12, fontWeight: 'bold' },
  historyPreview: { color: 'rgba(254,243,199,0.65)', fontSize: 10, marginTop: 3 },
  typingText: { color: '#FBBF24', fontSize: 12, paddingHorizontal: 10, paddingBottom: 2 },
});
