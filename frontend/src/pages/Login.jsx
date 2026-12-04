  async function handleSubmit(event) {
    event.preventDefault()
    setError('')

    try {
      const response = await api.post('/auth/login/', {
        username: username,
        password: password,
      })

      localStorage.setItem('access', response.data.access)
      localStorage.setItem('refresh', response.data.refresh)

      const me = await api.get('/auth/me/')

      if (me.data.role === 'admin') {
        navigate('/users')
      } else {
        navigate('/analytics')
      }
    } catch (err) {
      if (err.response) {
        setError('Wrong username or password.')
      } else {
        setError('Cannot reach the server. Is the backend running?')
      }
    }
  }