import React, { useEffect, useRef, useState } from 'react'
import {
  ActivityIndicator, Image, Keyboard, KeyboardAvoidingView, Platform, ScrollView,
  StatusBar, StyleSheet, Text, TextInput, TouchableOpacity, View, useWindowDimensions,
} from 'react-native'
import { OutlineIcon } from './OutlineIcon'

const photo = require('../assets/login-night.jpg')
const mark = require('../assets/taxio-login-mark.png')

export function LoginScreen({ t, email, setEmail, password, setPassword, busy, status, onLogin, onRegister }) {
  const { width } = useWindowDimensions()
  const [focus, setFocus] = useState(null)
  const [keyboard, setKeyboard] = useState(Keyboard.isVisible())
  const [visible, setVisible] = useState(false)
  const passRef = useRef(null)
  const emailLabel = t('Email','E-mail','E-mail')
  const passwordLabel = t('Password','Mot de passe','Wachtwoord')
  const editing = keyboard || focus !== null
  const heroHeight = editing ? 94 : Math.min(484, Math.max(270, width * .98))
  const photoHeight = Math.max(heroHeight, width * 1400 / 788)

  useEffect(() => {
    const show = Keyboard.addListener('keyboardDidShow', () => setKeyboard(true))
    const hide = Keyboard.addListener('keyboardDidHide', () => { setKeyboard(false); setFocus(null) })
    return () => { show.remove(); hide.remove() }
  }, [])

  const submit = () => {
    if (busy) return
    Keyboard.dismiss()
    onLogin()
  }
  const inputStyle = [css.input, Platform.OS==='android'&&{includeFontPadding:false}]
  return <View style={css.screen}>
    <StatusBar barStyle="light-content"/>
    <KeyboardAvoidingView behavior="padding" style={css.flex}>
      <ScrollView keyboardShouldPersistTaps="handled" keyboardDismissMode="none" contentContainerStyle={css.frame}>
        <View style={[css.hero,{height:heroHeight}]}>
          <Image accessible={false} source={photo} resizeMode="cover"
            style={[css.photo,{width,height:photoHeight,bottom:0}]}/>
          <View pointerEvents="none" style={[StyleSheet.absoluteFill,editing&&css.compactScrim]}/>
          <Image accessibilityLabel="TAXIO" source={mark} resizeMode="contain" style={editing?css.smallMark:css.mark}/>
        </View>
        <View style={[css.form,editing&&css.formCompact]}>
          <View style={[css.field,focus==='email'&&css.focused]}>
            <OutlineIcon name="mail" color="#C6D3E5"/>
            <TextInput accessibilityLabel={emailLabel} autoCapitalize="none" autoCorrect={false}
              inputMode="email" autoComplete="email" returnKeyType="next" submitBehavior="submit"
              onSubmitEditing={()=>passRef.current?.focus()} onFocus={()=>setFocus('email')}
              onBlur={()=>setFocus(v=>v==='email'?null:v)} selectionColor="#FFCF28"
              placeholderTextColor="#AABAD0" placeholder={emailLabel} value={email} onChangeText={setEmail} style={inputStyle}/>
          </View>
          <View style={[css.field,focus==='password'&&css.focused]}>
            <OutlineIcon name="lock" color="#C6D3E5"/>
            <TextInput ref={passRef} accessibilityLabel={passwordLabel} autoCapitalize="none" autoCorrect={false}
              secureTextEntry={!visible} autoComplete="current-password" returnKeyType="go" onSubmitEditing={submit}
              onFocus={()=>setFocus('password')} onBlur={()=>setFocus(v=>v==='password'?null:v)} selectionColor="#FFCF28"
              placeholderTextColor="#AABAD0" placeholder={passwordLabel} value={password} onChangeText={setPassword} style={inputStyle}/>
            <TouchableOpacity accessibilityRole="button"
              accessibilityLabel={visible?t('Hide password','Masquer le mot de passe','Verberg wachtwoord'):t('Show password','Afficher le mot de passe','Toon wachtwoord')}
              onPress={()=>setVisible(v=>!v)} style={css.eye}>
              <OutlineIcon name={visible?'eyeOff':'eye'} color="#C6D3E5"/>
            </TouchableOpacity>
          </View>
          <TouchableOpacity accessibilityRole="button" accessibilityState={{disabled:busy}} disabled={busy}
            onPress={submit} style={[css.login,busy&&css.disabled]}>
            {busy?<ActivityIndicator color="#101827"/>:<Text style={css.loginText}>{t('Log in','Connexion','Inloggen')}</Text>}
          </TouchableOpacity>
          <TouchableOpacity accessibilityRole="button" onPress={onRegister} style={css.register}>
            <Text style={css.registerText}>{t('Register your company','Inscrire votre entreprise','Registreer uw bedrijf')}</Text>
          </TouchableOpacity>
          {!!status&&!busy&&<Text accessibilityLiveRegion="polite" style={css.status}>{status}</Text>}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  </View>
}

const css = StyleSheet.create({
  screen:{flex:1,backgroundColor:'#091425'},
  flex:{flex:1},
  frame:{flexGrow:1,paddingTop:Platform.OS==='android'?(StatusBar.currentHeight||24):24,paddingBottom:24},
  hero:{alignItems:'center',overflow:'hidden',backgroundColor:'#101D33'},
  photo:{position:'absolute',left:0},
  compactScrim:{backgroundColor:'#08142465'},
  mark:{width:152,height:116,marginTop:10},
  smallMark:{width:70,height:70,marginTop:10},
  form:{alignSelf:'center',width:'100%',maxWidth:500,gap:11,paddingHorizontal:24,paddingTop:18},
  formCompact:{gap:8,paddingTop:10},
  field:{flexDirection:'row',alignItems:'center',paddingHorizontal:13,minHeight:50,borderWidth:1,
    borderColor:'#42556F',borderRadius:13,backgroundColor:'#17263E',gap:10},
  focused:{borderColor:'#FFCF28',backgroundColor:'#1D2D47'},
  input:{flex:1,minWidth:0,color:'#FFFFFF',fontSize:16,paddingVertical:13},
  eye:{minHeight:44,minWidth:44,alignItems:'center',justifyContent:'center',marginRight:-8},
  login:{minHeight:48,borderRadius:13,backgroundColor:'#FFCC00',alignItems:'center',justifyContent:'center',padding:10},
  loginText:{fontSize:17,fontWeight:'800',color:'#101827'},
  register:{minHeight:46,borderRadius:13,borderWidth:1,borderColor:'#9DAFC6',alignItems:'center',justifyContent:'center',padding:10},
  registerText:{fontSize:15,fontWeight:'700',color:'#FFFFFF',textAlign:'center'},
  disabled:{opacity:.65},
  status:{color:'#EBEEF4',fontSize:13,textAlign:'center'},
})
