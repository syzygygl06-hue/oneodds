export interface FlutterProjectFile {
  path: string;
  language: 'yaml' | 'dart' | 'xml' | 'markdown';
  description: string;
  content: string;
}

export function generateFlutterProjectFiles(backendBaseUrl: string): FlutterProjectFile[] {
  const cleanUrl = backendBaseUrl.replace(/\/$/, '') || 'https://YOUR_BACKEND_URL';

  return [
    {
      path: 'pubspec.yaml',
      language: 'yaml',
      description: 'Dependințe Flutter pentru iOS & Android (HTTP/SSE, microfon, redare audio, notificări locale).',
      content: `name: oneodds_bot
description: Asistent mobil Flutter (iOS & Android) pentru meciuri oficiale, estimare probabilități, chat/voce și alerte în timp real.
publish_to: 'none'
version: 1.0.0+1

environment:
  sdk: '>=3.4.0 <4.0.0'

dependencies:
  flutter:
    sdk: flutter
  http: ^1.2.2
  record: ^5.1.2
  audioplayers: ^6.1.0
  path_provider: ^2.1.4
  flutter_local_notifications: ^18.0.1
  cupertino_icons: ^1.0.8

dev_dependencies:
  flutter_test:
    sdk: flutter
  flutter_lints: ^4.0.0

flutter:
  uses-material-design: true
`,
    },
    {
      path: 'lib/config/app_config.dart',
      language: 'dart',
      description: 'Configurarea URL-ului backend conectat la serverul OneOdds Bot.',
      content: `class AppConfig {
  static const String baseUrl = '$cleanUrl';
}
`,
    },
    {
      path: 'lib/models/odds_models.dart',
      language: 'dart',
      description: 'Modele Dart pentru meciuri oficiale, probabilități statistice și alerte în timp real.',
      content: `class MarketProbability {
  final String id;
  final String label;
  final double probabilityPct;
  final String confidenceTier;
  final String rationale;
  final bool isBestPick;

  MarketProbability({
    required this.id,
    required this.label,
    required this.probabilityPct,
    required this.confidenceTier,
    required this.rationale,
    required this.isBestPick,
  });

  factory MarketProbability.fromJson(Map<String, dynamic> json) {
    return MarketProbability(
      id: json['id'] ?? '',
      label: json['label'] ?? '',
      probabilityPct: (json['probabilityPct'] as num).toDouble(),
      confidenceTier: json['confidenceTier'] ?? 'Medie',
      rationale: json['rationale'] ?? '',
      isBestPick: json['isBestPick'] ?? false,
    );
  }
}

class TrackedMatch {
  final String id;
  final String sport;
  final String league;
  final String matchName;
  final String statusText;
  final bool isLive;
  final List<MarketProbability> outcomes;

  TrackedMatch({
    required this.id,
    required this.sport,
    required this.league,
    required this.matchName,
    required this.statusText,
    required this.isLive,
    required this.outcomes,
  });

  factory TrackedMatch.fromJson(Map<String, dynamic> json) {
    final rawOutcomes = (json['outcomes'] as List<dynamic>? ?? []);
    return TrackedMatch(
      id: json['id'] ?? '',
      sport: json['sport'] ?? 'Fotbal',
      league: json['league'] ?? '',
      matchName: json['matchName'] ?? '',
      statusText: json['statusText'] ?? '',
      isLive: json['isLive'] ?? false,
      outcomes: rawOutcomes.map((o) => MarketProbability.fromJson(o)).toList(),
    );
  }
}

class TriggeredAlert {
  final String id;
  final String ruleName;
  final String matchName;
  final String outcomeLabel;
  final double probabilityPct;
  final String reason;
  final String triggeredAt;

  TriggeredAlert({
    required this.id,
    required this.ruleName,
    required this.matchName,
    required this.outcomeLabel,
    required this.probabilityPct,
    required this.reason,
    required this.triggeredAt,
  });

  factory TriggeredAlert.fromJson(Map<String, dynamic> json) {
    return TriggeredAlert(
      id: json['id'] ?? '',
      ruleName: json['ruleName'] ?? '',
      matchName: json['matchName'] ?? '',
      outcomeLabel: json['outcomeLabel'] ?? '',
      probabilityPct: (json['probabilityPct'] as num).toDouble(),
      reason: json['reason'] ?? '',
      triggeredAt: json['triggeredAt'] ?? '',
    );
  }
}
`,
    },
    {
      path: 'lib/services/api_service.dart',
      language: 'dart',
      description: 'Client REST + SSE în timp real pentru meciuri oficiale, chat, transcriere vocală și sinteză TTS.',
      content: `import 'dart:async';
import 'dart:convert';
import 'package:http/http.dart' as http;
import '../config/app_config.dart';

class ApiService {
  final http.Client _client = http.Client();

  Future<Map<String, dynamic>> fetchState() async {
    final res = await _client.get(Uri.parse('\${AppConfig.baseUrl}/api/state'));
    if (res.statusCode != 200) {
      throw Exception('Eroare la încărcarea datelor oficiale (\${res.statusCode})');
    }
    return jsonDecode(res.body) as Map<String, dynamic>;
  }

  Stream<Map<String, dynamic>> subscribeStream() async* {
    final request = http.Request('GET', Uri.parse('\${AppConfig.baseUrl}/api/stream'));
    request.headers['Accept'] = 'text/event-stream';
    final streamedResponse = await _client.send(request);

    String currentEvent = 'message';
    await for (final line in streamedResponse.stream
        .transform(utf8.decoder)
        .transform(const LineSplitter())) {
      if (line.startsWith('event:')) {
        currentEvent = line.substring(6).trim();
      } else if (line.startsWith('data:')) {
        final jsonStr = line.substring(5).trim();
        if (jsonStr.isNotEmpty) {
          yield {
            'event': currentEvent,
            'data': jsonDecode(jsonStr),
          };
        }
      }
    }
  }

  Future<String> sendChatMessage(
    String message,
    List<Map<String, String>> history,
  ) async {
    final res = await _client.post(
      Uri.parse('\${AppConfig.baseUrl}/api/chat'),
      headers: {'Content-Type': 'application/json'},
      body: jsonEncode({'message': message, 'history': history}),
    );
    final payload = jsonDecode(res.body) as Map<String, dynamic>;
    if (res.statusCode != 200) {
      throw Exception(payload['error'] ?? 'Eroare chat');
    }
    return payload['text'] as String;
  }

  Future<String> transcribeAudio(String base64Audio, String mimeType) async {
    final res = await _client.post(
      Uri.parse('\${AppConfig.baseUrl}/api/voice/transcribe'),
      headers: {'Content-Type': 'application/json'},
      body: jsonEncode({'base64Audio': base64Audio, 'mimeType': mimeType}),
    );
    final payload = jsonDecode(res.body) as Map<String, dynamic>;
    if (res.statusCode != 200) {
      throw Exception(payload['error'] ?? 'Eroare transcriere');
    }
    return payload['text'] as String;
  }

  Future<String> synthesizeSpeech(String text, {String voiceName = 'Kore'}) async {
    final res = await _client.post(
      Uri.parse('\${AppConfig.baseUrl}/api/voice/speak'),
      headers: {'Content-Type': 'application/json'},
      body: jsonEncode({'text': text, 'voiceName': voiceName}),
    );
    final payload = jsonDecode(res.body) as Map<String, dynamic>;
    if (res.statusCode != 200) {
      throw Exception(payload['error'] ?? 'Eroare sinteză vocală');
    }
    return payload['audioBase64'] as String;
  }

  Future<void> createAlertRule({
    required String name,
    required String sport,
    required double minProbPct,
  }) async {
    await _client.post(
      Uri.parse('\${AppConfig.baseUrl}/api/alerts/rules'),
      headers: {'Content-Type': 'application/json'},
      body: jsonEncode({
        'name': name,
        'sport': sport,
        'minProbPct': minProbPct,
      }),
    );
  }
}
`,
    },
    {
      path: 'lib/services/notification_service.dart',
      language: 'dart',
      description: 'Notificări locale native pe iOS și Android la declanșarea alertelor de probabilitate ridicată.',
      content: `import 'package:flutter_local_notifications/flutter_local_notifications.dart';
import '../models/odds_models.dart';

class NotificationService {
  static final FlutterLocalNotificationsPlugin _plugin =
      FlutterLocalNotificationsPlugin();

  static Future<void> init() async {
    const androidSettings = AndroidInitializationSettings('@mipmap/ic_launcher');
    const iosSettings = DarwinInitializationSettings(
      requestAlertPermission: true,
      requestBadgePermission: true,
      requestSoundPermission: true,
    );

    await _plugin.initialize(
      const InitializationSettings(android: androidSettings, iOS: iosSettings),
    );
  }

  static Future<void> showOddsAlert(TriggeredAlert alert) async {
    const androidDetails = AndroidNotificationDetails(
      'oneodds_alerts',
      'Alerte Probabilitate Ridicată',
      channelDescription: 'Notificări în timp real pentru meciuri oficiale cu șansă mare.',
      importance: Importance.max,
      priority: Priority.high,
    );
    const iosDetails = DarwinNotificationDetails(
      presentAlert: true,
      presentSound: true,
    );

    await _plugin.show(
      alert.hashCode,
      'Șansă ridicată: \${alert.matchName}',
      '\${alert.outcomeLabel} — \${alert.probabilityPct.toStringAsFixed(0)}% probabilitate',
      const NotificationDetails(android: androidDetails, iOS: iosDetails),
    );
  }
}
`,
    },
    {
      path: 'lib/services/voice_service.dart',
      language: 'dart',
      description: 'Înregistrare microfon (.m4a) compatibilă iOS/Android și redare WAV din răspunsul TTS.',
      content: `import 'dart:convert';
import 'dart:io';
import 'package:audioplayers/audioplayers.dart';
import 'package:path_provider/path_provider.dart';
import 'package:record/record.dart';

class VoiceService {
  final AudioRecorder _recorder = AudioRecorder();
  final AudioPlayer _player = AudioPlayer();
  String? _currentPath;

  Future<bool> startRecording() async {
    if (!await _recorder.hasPermission()) return false;
    final dir = await getTemporaryDirectory();
    _currentPath = '\${dir.path}/voice_query_\${DateTime.now().millisecondsSinceEpoch}.m4a';
    await _recorder.start(
      const RecordConfig(encoder: AudioEncoder.aacLc, bitRate: 128000, sampleRate: 44100),
      path: _currentPath!,
    );
    return true;
  }

  Future<String?> stopAndEncodeBase64() async {
    final path = await _recorder.stop();
    if (path == null) return null;
    final bytes = await File(path).readAsBytes();
    return base64Encode(bytes);
  }

  Future<void> playWavBase64(String base64Wav) async {
    final bytes = base64Decode(base64Wav);
    final dir = await getTemporaryDirectory();
    final file = File('\${dir.path}/bot_reply_\${DateTime.now().millisecondsSinceEpoch}.wav');
    await file.writeAsBytes(bytes);
    await _player.stop();
    await _player.play(DeviceFileSource(file.path));
  }

  void dispose() {
    _recorder.dispose();
    _player.dispose();
  }
}
`,
    },
    {
      path: 'lib/main.dart',
      language: 'dart',
      description: 'Punctul de intrare Flutter cu navigare bottom-bar nativă pentru Meciuri, Chat/Voce și Alerte.',
      content: `import 'dart:async';
import 'package:flutter/material.dart';
import 'models/odds_models.dart';
import 'services/api_service.dart';
import 'services/notification_service.dart';
import 'screens/odds_screen.dart';
import 'screens/chat_voice_screen.dart';
import 'screens/alerts_screen.dart';

void main() async {
  WidgetsFlutterBinding.ensureInitialized();
  await NotificationService.init();
  runApp(const OneOddsApp());
}

class OneOddsApp extends StatelessWidget {
  const OneOddsApp({super.key});

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'OneOdds Bot',
      debugShowCheckedModeBanner: false,
      theme: ThemeData(
        brightness: Brightness.dark,
        scaffoldBackgroundColor: const Color(0xFF0B0F17),
        colorScheme: const ColorScheme.dark(
          primary: Color(0xFF10B981),
          surface: Color(0xFF131A26),
        ),
        useMaterial3: true,
      ),
      home: const HomeShell(),
    );
  }
}

class HomeShell extends StatefulWidget {
  const HomeShell({super.key});

  @override
  State<HomeShell> createState() => _HomeShellState();
}

class _HomeShellState extends State<HomeShell> {
  final ApiService _api = ApiService();
  int _tabIndex = 0;
  List<TrackedMatch> _matches = [];
  List<TriggeredAlert> _alerts = [];
  StreamSubscription<Map<String, dynamic>>? _streamSub;

  @override
  void initState() {
    super.initState();
    _loadInitial();
    _connectStream();
  }

  Future<void> _loadInitial() async {
    final snapshot = await _api.fetchState();
    if (!mounted) return;
    setState(() {
      _matches = (snapshot['matches'] as List<dynamic>)
          .map((m) => TrackedMatch.fromJson(m))
          .toList();
      _alerts = (snapshot['alerts'] as List<dynamic>)
          .map((a) => TriggeredAlert.fromJson(a))
          .toList();
    });
  }

  void _connectStream() {
    _streamSub = _api.subscribeStream().listen((event) {
      if (!mounted) return;
      if (event['event'] == 'state_update') {
        final data = event['data'] as Map<String, dynamic>;
        setState(() {
          _matches = (data['matches'] as List<dynamic>)
              .map((m) => TrackedMatch.fromJson(m))
              .toList();
          _alerts = (data['alerts'] as List<dynamic>)
              .map((a) => TriggeredAlert.fromJson(a))
              .toList();
        });
      } else if (event['event'] == 'alert_triggered') {
        final alert = TriggeredAlert.fromJson(event['data'] as Map<String, dynamic>);
        NotificationService.showOddsAlert(alert);
      }
    });
  }

  @override
  void dispose() {
    _streamSub?.cancel();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final screens = [
      OddsScreen(matches: _matches),
      ChatVoiceScreen(api: _api),
      AlertsScreen(alerts: _alerts, api: _api),
    ];

    return Scaffold(
      body: SafeArea(child: screens[_tabIndex]),
      bottomNavigationBar: NavigationBar(
        backgroundColor: const Color(0xFF131A26),
        selectedIndex: _tabIndex,
        onDestinationSelected: (idx) => setState(() => _tabIndex = idx),
        destinations: const [
          NavigationDestination(icon: Icon(Icons.show_chart), label: 'Meciuri'),
          NavigationDestination(icon: Icon(Icons.mic), label: 'Chat & Voce'),
          NavigationDestination(icon: Icon(Icons.notifications_active), label: 'Alerte'),
        ],
      ),
    );
  }
}
`,
    },
    {
      path: 'lib/screens/odds_screen.dart',
      language: 'dart',
      description: 'Ecran mobil cu meciurile oficiale curente și probabilitățile estimate (%).',
      content: `import 'package:flutter/material.dart';
import '../models/odds_models.dart';

class OddsScreen extends StatefulWidget {
  final List<TrackedMatch> matches;
  const OddsScreen({super.key, required this.matches});

  @override
  State<OddsScreen> createState() => _OddsScreenState();
}

class _OddsScreenState extends State<OddsScreen> {
  String _selectedSport = 'Toate';
  final _sports = const ['Toate', 'Fotbal', 'Baschet'];

  @override
  Widget build(BuildContext context) {
    final filtered = _selectedSport == 'Toate'
        ? widget.matches
        : widget.matches.where((m) => m.sport == _selectedSport).toList();

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        const Padding(
          padding: EdgeInsets.fromLTRB(16, 16, 16, 8),
          child: Text(
            'Meciuri Oficiale & Probabilități',
            style: TextStyle(fontSize: 21, fontWeight: FontWeight.w700),
          ),
        ),
        SizedBox(
          height: 44,
          child: ListView.separated(
            scrollDirection: Axis.horizontal,
            padding: const EdgeInsets.symmetric(horizontal: 16),
            itemBuilder: (_, i) {
              final sport = _sports[i];
              final active = sport == _selectedSport;
              return ChoiceChip(
                label: Text(sport),
                selected: active,
                onSelected: (_) => setState(() => _selectedSport = sport),
              );
            },
            separatorBuilder: (_, __) => const SizedBox(width: 8),
            itemCount: _sports.length,
          ),
        ),
        const SizedBox(height: 8),
        Expanded(
          child: ListView.separated(
            padding: const EdgeInsets.all(16),
            itemCount: filtered.length,
            separatorBuilder: (_, __) => const SizedBox(height: 12),
            itemBuilder: (_, idx) {
              final m = filtered[idx];
              return Container(
                padding: const EdgeInsets.all(14),
                decoration: BoxDecoration(
                  color: const Color(0xFF131A26),
                  borderRadius: BorderRadius.circular(14),
                  border: Border.all(color: Colors.white10),
                ),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      '\${m.sport} · \${m.league} · \${m.statusText}',
                      style: const TextStyle(color: Colors.white54, fontSize: 12),
                    ),
                    const SizedBox(height: 4),
                    Text(
                      m.matchName,
                      style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w600),
                    ),
                    const SizedBox(height: 10),
                    ...m.outcomes.map((o) => Padding(
                          padding: const EdgeInsets.only(bottom: 6),
                          child: Row(
                            mainAxisAlignment: MainAxisAlignment.spaceBetween,
                            children: [
                              Expanded(
                                child: Text(
                                  o.label,
                                  style: TextStyle(
                                    fontWeight: o.isBestPick ? FontWeight.w600 : FontWeight.w400,
                                    color: o.isBestPick ? const Color(0xFF10B981) : Colors.white,
                                  ),
                                ),
                              ),
                              Text(
                                '\${o.probabilityPct.toStringAsFixed(0)}%',
                                style: TextStyle(
                                  color: o.isBestPick ? const Color(0xFF10B981) : Colors.white70,
                                  fontWeight: FontWeight.w700,
                                  fontFeatures: const [FontFeature.tabularFigures()],
                                ),
                              ),
                            ],
                          ),
                        )),
                  ],
                ),
              );
            },
          ),
        ),
      ],
    );
  }
}
`,
    },
    {
      path: 'lib/screens/chat_voice_screen.dart',
      language: 'dart',
      description: 'Interfață de Chat și Voce cu microfon push-to-talk și redare vocală automată.',
      content: `import 'package:flutter/material.dart';
import '../services/api_service.dart';
import '../services/voice_service.dart';

class ChatVoiceScreen extends StatefulWidget {
  final ApiService api;
  const ChatVoiceScreen({super.key, required this.api});

  @override
  State<ChatVoiceScreen> createState() => _ChatVoiceScreenState();
}

class _ChatVoiceScreenState extends State<ChatVoiceScreen> {
  final TextEditingController _controller = TextEditingController();
  final VoiceService _voice = VoiceService();
  final List<Map<String, String>> _messages = [];
  bool _recording = false;
  bool _loading = false;
  bool _autoSpeak = true;

  Future<void> _sendText(String text) async {
    final trimmed = text.trim();
    if (trimmed.isEmpty || _loading) return;
    _controller.clear();
    setState(() {
      _messages.add({'role': 'user', 'text': trimmed});
      _loading = true;
    });

    try {
      final reply = await widget.api.sendChatMessage(trimmed, _messages);
      if (!mounted) return;
      setState(() => _messages.add({'role': 'assistant', 'text': reply}));
      if (_autoSpeak) {
        final wav = await widget.api.synthesizeSpeech(reply);
        await _voice.playWavBase64(wav);
      }
    } catch (e) {
      if (!mounted) return;
      setState(() => _messages.add({'role': 'assistant', 'text': 'Eroare: \$e'}));
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _toggleMic() async {
    if (_recording) {
      setState(() => _recording = false);
      final base64Audio = await _voice.stopAndEncodeBase64();
      if (base64Audio == null) return;
      setState(() => _loading = true);
      try {
        final transcript = await widget.api.transcribeAudio(base64Audio, 'audio/mp4');
        await _sendText(transcript);
      } finally {
        if (mounted) setState(() => _loading = false);
      }
    } else {
      final started = await _voice.startRecording();
      if (started && mounted) setState(() => _recording = true);
    }
  }

  @override
  void dispose() {
    _controller.dispose();
    _voice.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return Column(
      children: [
        Padding(
          padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
          child: Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              const Text(
                'Asistent Chat & Voce',
                style: TextStyle(fontSize: 20, fontWeight: FontWeight.w700),
              ),
              Row(
                children: [
                  const Text('Voce', style: TextStyle(fontSize: 13)),
                  Switch(
                    value: _autoSpeak,
                    onChanged: (v) => setState(() => _autoSpeak = v),
                  ),
                ],
              ),
            ],
          ),
        ),
        Expanded(
          child: ListView.builder(
            padding: const EdgeInsets.all(16),
            itemCount: _messages.length,
            itemBuilder: (_, idx) {
              final msg = _messages[idx];
              final isUser = msg['role'] == 'user';
              return Align(
                alignment: isUser ? Alignment.centerRight : Alignment.centerLeft,
                child: Container(
                  margin: const EdgeInsets.only(bottom: 10),
                  padding: const EdgeInsets.all(12),
                  constraints: const BoxConstraints(maxWidth: 310),
                  decoration: BoxDecoration(
                    color: isUser ? const Color(0xFF10B981) : const Color(0xFF131A26),
                    borderRadius: BorderRadius.circular(14),
                  ),
                  child: Text(
                    msg['text'] ?? '',
                    style: TextStyle(color: isUser ? Colors.black : Colors.white),
                  ),
                ),
              );
            },
          ),
        ),
        if (_loading) const LinearProgressIndicator(minHeight: 2),
        Padding(
          padding: const EdgeInsets.all(12),
          child: Row(
            children: [
              IconButton.filled(
                onPressed: _toggleMic,
                style: IconButton.styleFrom(
                  backgroundColor: _recording ? Colors.redAccent : const Color(0xFF1E293B),
                ),
                icon: Icon(_recording ? Icons.stop : Icons.mic),
              ),
              const SizedBox(width: 8),
              Expanded(
                child: TextField(
                  controller: _controller,
                  decoration: const InputDecoration(
                    hintText: 'Întreabă de meciuri sau setează o alertă...',
                    border: OutlineInputBorder(),
                    isDense: true,
                  ),
                  onSubmitted: _sendText,
                ),
              ),
              const SizedBox(width: 8),
              IconButton.filled(
                onPressed: () => _sendText(_controller.text),
                icon: const Icon(Icons.send),
              ),
            ],
          ),
        ),
      ],
    );
  }
}
`,
    },
    {
      path: 'lib/screens/alerts_screen.dart',
      language: 'dart',
      description: 'Ecran pentru alertele declanșate în timp real și creare regulă rapidă.',
      content: `import 'package:flutter/material.dart';
import '../models/odds_models.dart';
import '../services/api_service.dart';

class AlertsScreen extends StatelessWidget {
  final List<TriggeredAlert> alerts;
  final ApiService api;

  const AlertsScreen({super.key, required this.alerts, required this.api});

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(16, 16, 16, 8),
          child: Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              const Text(
                'Alerte în Timp Real',
                style: TextStyle(fontSize: 22, fontWeight: FontWeight.w700),
              ),
              FilledButton(
                onPressed: () => api.createAlertRule(
                  name: 'Fotbal Prob >= 72%',
                  sport: 'Fotbal',
                  minProbPct: 72.0,
                ),
                child: const Text('+ Regulă'),
              ),
            ],
          ),
        ),
        Expanded(
          child: alerts.isEmpty
              ? const Center(child: Text('Nicio alertă declanșată momentan.'))
              : ListView.separated(
                  padding: const EdgeInsets.all(16),
                  itemCount: alerts.length,
                  separatorBuilder: (_, __) => const SizedBox(height: 10),
                  itemBuilder: (_, i) {
                    final a = alerts[i];
                    return Container(
                      padding: const EdgeInsets.all(14),
                      decoration: BoxDecoration(
                        color: const Color(0xFF131A26),
                        borderRadius: BorderRadius.circular(14),
                        border: Border.all(color: const Color(0xFF10B981).withOpacity(0.35)),
                      ),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            a.matchName,
                            style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w600),
                          ),
                          const SizedBox(height: 4),
                          Text('\${a.outcomeLabel} — \${a.probabilityPct.toStringAsFixed(0)}%'),
                          const SizedBox(height: 4),
                          Text(
                            a.reason,
                            style: const TextStyle(color: Color(0xFF10B981), fontSize: 13),
                          ),
                        ],
                      ),
                    );
                  },
                ),
        ),
      ],
    );
  }
}
`,
    },
    {
      path: 'android/app/src/main/AndroidManifest.xml',
      language: 'xml',
      description: 'Permisiuni Android necesare pentru microfon, internet și notificări în timp real.',
      content: `<manifest xmlns:android="http://schemas.android.com/apk/res/android">
    <uses-permission android:name="android.permission.INTERNET" />
    <uses-permission android:name="android.permission.RECORD_AUDIO" />
    <uses-permission android:name="android.permission.POST_NOTIFICATIONS" />

    <application
        android:label="OneOdds Bot"
        android:name="\${applicationName}"
        android:icon="@mipmap/ic_launcher">
        <activity
            android:name=".MainActivity"
            android:exported="true"
            android:launchMode="singleTop"
            android:theme="@style/LaunchTheme"
            android:configChanges="orientation|keyboardHidden|keyboard|screenSize|smallestScreenSize|locale|layoutDirection|fontScale|screenLayout|density|uiMode"
            android:hardwareAccelerated="true"
            android:windowSoftInputMode="adjustResize">
            <intent-filter>
                <action android:name="android.intent.action.MAIN"/>
                <category android:name="android.intent.category.LAUNCHER"/>
            </intent-filter>
        </activity>
    </application>
</manifest>
`,
    },
    {
      path: 'ios/Runner/Info.plist',
      language: 'xml',
      description: 'Permisiuni iOS (iPhone) pentru microfon și audio în background.',
      content: `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>CFBundleDisplayName</key>
  <string>OneOdds Bot</string>
  <key>NSMicrophoneUsageDescription</key>
  <string>OneOdds Bot folosește microfonul pentru comenzi și întrebări vocale despre meciuri.</string>
  <key>UIBackgroundModes</key>
  <array>
    <string>fetch</string>
    <string>remote-notification</string>
  </array>
</dict>
</plist>
`,
    },
    {
      path: 'README.md',
      language: 'markdown',
      description: 'Instrucțiuni pas cu pas pentru rularea pe iPhone și Android.',
      content: `# OneOdds Bot — Aplicație Mobilă Flutter (iOS & Android)

Acest proiect Flutter se conectează direct la backend-ul tău OneOdds Bot (\`$cleanUrl\`).

## Pornire rapidă
1. Asigură-te că ai instalat Flutter SDK (\`flutter doctor\`).
2. Creează scheletul nativ iOS/Android dacă nu există deja în folder:
   \`\`\`bash
   flutter create --platforms=ios,android .
   \`\`\`
3. Instalează pachetele:
   \`\`\`bash
   flutter pub get
   \`\`\`
4. Rulează pe Android sau iOS (Simulator / iPhone fizic):
   \`\`\`bash
   flutter run
   \`\`\`
`,
    },
  ];
}
