package ru.vectrlab.soglasovanie

import android.content.Context
import android.content.Intent
import android.os.Build
import android.os.Bundle
import android.speech.RecognitionListener
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer

/**
 * Голосовой ввод штатными средствами, с приоритетом офлайн:
 *  1) распознавание на устройстве (Android 12+, если для русского скачан языковой пакет);
 *  2) системный сервис распознавания (Google, Huawei/Honor и др.) с EXTRA_PREFER_OFFLINE;
 *  3) если сервисов нет — null: интерфейс предлагает микрофон на клавиатуре.
 */
class Speech(private val context: Context) {
    private var recognizer: SpeechRecognizer? = null

    fun available() = SpeechRecognizer.isRecognitionAvailable(context) ||
        (Build.VERSION.SDK_INT >= 31 && SpeechRecognizer.isOnDeviceRecognitionAvailable(context))

    /** onResult(text, offline, error) вызывается на главном потоке. */
    fun listen(onResult: (String?, Boolean, String?) -> Unit) {
        cancel()
        if (Build.VERSION.SDK_INT >= 31 && SpeechRecognizer.isOnDeviceRecognitionAvailable(context)) {
            start(SpeechRecognizer.createOnDeviceSpeechRecognizer(context), true) { text, err ->
                if (text != null || err == "cancel") onResult(text, true, err)
                else systemOrKeyboard(onResult)                 // нет русского пакета на устройстве и т. п.
            }
        } else {
            systemOrKeyboard(onResult)
        }
    }

    private fun systemOrKeyboard(onResult: (String?, Boolean, String?) -> Unit) {
        if (!SpeechRecognizer.isRecognitionAvailable(context)) {
            onResult(null, false, "Распознавание речи на устройстве не найдено — используйте микрофон на клавиатуре")
            return
        }
        start(SpeechRecognizer.createSpeechRecognizer(context), false) { text, err -> onResult(text, false, err) }
    }

    private fun start(r: SpeechRecognizer, onDevice: Boolean, done: (String?, String?) -> Unit) {
        recognizer = r
        var finished = false
        fun finish(text: String?, err: String?) { if (!finished) { finished = true; r.destroy(); recognizer = null; done(text, err) } }
        r.setRecognitionListener(object : RecognitionListener {
            override fun onResults(b: Bundle?) {
                finish(b?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)?.firstOrNull(), if (b == null) "Речь не распознана" else null)
            }
            override fun onError(error: Int) {
                finish(null, when (error) {
                    SpeechRecognizer.ERROR_NO_MATCH, SpeechRecognizer.ERROR_SPEECH_TIMEOUT -> "Речь не распознана, повторите"
                    SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS -> "Нет доступа к микрофону"
                    SpeechRecognizer.ERROR_NETWORK, SpeechRecognizer.ERROR_NETWORK_TIMEOUT -> "Нет интернета для распознавания — включите офлайн-распознавание русского языка"
                    else -> "Ошибка распознавания ($error)"
                })
            }
            override fun onReadyForSpeech(p: Bundle?) {}
            override fun onBeginningOfSpeech() {}
            override fun onRmsChanged(v: Float) {}
            override fun onBufferReceived(b: ByteArray?) {}
            override fun onEndOfSpeech() {}
            override fun onPartialResults(b: Bundle?) {}
            override fun onEvent(t: Int, b: Bundle?) {}
        })
        val i = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH)
            .putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
            .putExtra(RecognizerIntent.EXTRA_LANGUAGE, "ru-RU")
            .putExtra(RecognizerIntent.EXTRA_PREFER_OFFLINE, true)
            .putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 1)
        if (!onDevice) i.putExtra(RecognizerIntent.EXTRA_CALLING_PACKAGE, context.packageName)
        r.startListening(i)
    }

    fun cancel() { recognizer?.let { it.cancel(); it.destroy() }; recognizer = null }
}
