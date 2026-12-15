package com.overpass.racing;

import android.app.Activity;
import android.os.Bundle;
import android.view.InputDevice;
import android.view.KeyEvent;
import android.view.MotionEvent;
import android.view.View;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import java.util.Locale;

/**
 * Hosts the Overpass 3D game (assets/game) in a full-screen WebView.
 * TV remote keys go straight to the game as arrow/Enter keys.
 * Game controllers (PS4 DualShock over Bluetooth, Xbox, etc.) are read here
 * and passed to the game through window.OverpassPad.
 */
public class MainActivity extends Activity {
    private WebView web;
    private float lastX, lastGas, lastBrake;
    private int hatX, hatY;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);

        web = new WebView(this);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);              // saves money, cars and best laps
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setAllowFileAccess(true);
        web.setWebViewClient(new WebViewClient());
        web.setWebChromeClient(new WebChromeClient());
        web.setBackgroundColor(0xFF0B1526);
        web.addJavascriptInterface(new Bridge(), "Android");
        web.setFocusable(true);
        web.setFocusableInTouchMode(true);
        setContentView(web);
        hideBars();
        web.loadUrl("file:///android_asset/game/index.html");
        web.requestFocus();
    }

    private void hideBars() {
        web.setSystemUiVisibility(View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN);
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) hideBars();
    }

    @Override protected void onPause() { super.onPause(); js("window.OP_back&&window.__op&&(__op.W.state==='race'||__op.W.state==='count')&&OP_back()"); web.onPause(); }
    @Override protected void onResume() { super.onResume(); web.onResume(); }
    @Override protected void onDestroy() { web.destroy(); super.onDestroy(); }

    private void js(String code) { web.evaluateJavascript(code, null); }

    private static boolean isPadKey(KeyEvent e) {
        int src = e.getSource();
        boolean padSource = (src & InputDevice.SOURCE_GAMEPAD) == InputDevice.SOURCE_GAMEPAD
                || (src & InputDevice.SOURCE_JOYSTICK) == InputDevice.SOURCE_JOYSTICK;
        return padSource || KeyEvent.isGamepadButton(e.getKeyCode());
    }

    private static String padName(int code) {
        switch (code) {
            case KeyEvent.KEYCODE_BUTTON_A: return "A";        // PS4 cross
            case KeyEvent.KEYCODE_BUTTON_B: return "B";        // PS4 circle
            case KeyEvent.KEYCODE_BUTTON_X: return "X";        // PS4 square
            case KeyEvent.KEYCODE_BUTTON_Y: return "Y";        // PS4 triangle
            case KeyEvent.KEYCODE_BUTTON_L1: return "L1";
            case KeyEvent.KEYCODE_BUTTON_R1: return "R1";
            case KeyEvent.KEYCODE_BUTTON_L2: return "L2";
            case KeyEvent.KEYCODE_BUTTON_R2: return "R2";
            case KeyEvent.KEYCODE_BUTTON_START: return "START"; // PS4 options
            case KeyEvent.KEYCODE_BUTTON_SELECT: return "SELECT"; // PS4 share
            case KeyEvent.KEYCODE_BUTTON_MODE: return "SELECT";
            case KeyEvent.KEYCODE_DPAD_UP: return "UP";
            case KeyEvent.KEYCODE_DPAD_DOWN: return "DOWN";
            case KeyEvent.KEYCODE_DPAD_LEFT: return "LEFT";
            case KeyEvent.KEYCODE_DPAD_RIGHT: return "RIGHT";
            case KeyEvent.KEYCODE_DPAD_CENTER: return "A";
            default: return null;
        }
    }

    @Override
    public boolean dispatchKeyEvent(KeyEvent e) {
        int code = e.getKeyCode();
        boolean down = e.getAction() == KeyEvent.ACTION_DOWN;
        if (code == KeyEvent.KEYCODE_BACK || code == KeyEvent.KEYCODE_ESCAPE) {
            if (!down && e.getAction() == KeyEvent.ACTION_UP) {
                web.evaluateJavascript("window.OP_back?OP_back():'exit'", v -> { if ("\"exit\"".equals(v)) finish(); });
            }
            return true;
        }
        if (isPadKey(e)) {
            String name = padName(code);
            if (name != null) {
                if (e.getRepeatCount() == 0) js("window.OverpassPad&&OverpassPad.btn('" + name + "'," + down + ")");
                if (code == KeyEvent.KEYCODE_BUTTON_R2) sendAxes(lastX, down ? 1f : 0f, lastBrake);
                if (code == KeyEvent.KEYCODE_BUTTON_L2) sendAxes(lastX, lastGas, down ? 1f : 0f);
                return true;
            }
        }
        return super.dispatchKeyEvent(e);
    }

    private static float axis(MotionEvent e, int a) { return e.getAxisValue(a); }

    @Override
    public boolean dispatchGenericMotionEvent(MotionEvent e) {
        int src = e.getSource();
        boolean joy = (src & InputDevice.SOURCE_JOYSTICK) == InputDevice.SOURCE_JOYSTICK
                || (src & InputDevice.SOURCE_GAMEPAD) == InputDevice.SOURCE_GAMEPAD;
        if (joy && e.getAction() == MotionEvent.ACTION_MOVE) {
            float x = axis(e, MotionEvent.AXIS_X);
            if (Math.abs(x) < 0.12f) x = 0f;
            float gas = Math.max(axis(e, MotionEvent.AXIS_RTRIGGER), axis(e, MotionEvent.AXIS_GAS));
            float brake = Math.max(axis(e, MotionEvent.AXIS_LTRIGGER), axis(e, MotionEvent.AXIS_BRAKE));
            sendAxes(x, gas, brake);
            // D-pad reported as a "hat" on many controllers (including the PS4 one)
            int hx = Math.round(axis(e, MotionEvent.AXIS_HAT_X)), hy = Math.round(axis(e, MotionEvent.AXIS_HAT_Y));
            if (hx != hatX) {
                if (hatX < 0) js("OverpassPad.btn('LEFT',false)"); if (hatX > 0) js("OverpassPad.btn('RIGHT',false)");
                if (hx < 0) js("OverpassPad.btn('LEFT',true)"); if (hx > 0) js("OverpassPad.btn('RIGHT',true)");
                hatX = hx;
            }
            if (hy != hatY) {
                if (hatY < 0) js("OverpassPad.btn('UP',false)"); if (hatY > 0) js("OverpassPad.btn('DOWN',false)");
                if (hy < 0) js("OverpassPad.btn('UP',true)"); if (hy > 0) js("OverpassPad.btn('DOWN',true)");
                hatY = hy;
            }
            return true;
        }
        return super.dispatchGenericMotionEvent(e);
    }

    private void sendAxes(float x, float gas, float brake) {
        lastX = x; lastGas = gas; lastBrake = brake;
        js(String.format(Locale.US, "window.OverpassPad&&OverpassPad.axes(%.3f,%.3f,%.3f)", x, gas, brake));
    }

    private class Bridge {
        @JavascriptInterface public void exit() { runOnUiThread(MainActivity.this::finish); }
    }
}
